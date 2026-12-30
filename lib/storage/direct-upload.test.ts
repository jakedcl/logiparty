import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { NoSuchKey, S3Client } from "@aws-sdk/client-s3";
import { createDirectUpload, readFormFile } from "./direct-upload";
import { DIRECT_UPLOAD_PREFIX } from "./direct-upload-field";
import { MAX_UPLOAD_BYTES, UploadRejectedError } from "./upload-check";

Object.assign(process.env, {
  R2_ACCOUNT_ID: "account",
  R2_ACCESS_KEY_ID: "id",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET_NAME: "bucket",
});

const user = { id: "user-1", orgId: "org-1" };
const own = "incoming/org-1/user-1/00000000-0000-4000-8000-000000000000";
const bytes = new Uint8Array([0xff, 0xd8, 0xff]);

let size = bytes.length;
const send = mock.method(S3Client.prototype, "send", async () => ({
  ContentLength: size,
  Body: { transformToByteArray: async () => bytes },
}));

beforeEach(() => {
  size = bytes.length;
  send.mock.resetCalls();
});

function form(key: unknown) {
  const formData = new FormData();
  formData.set(
    "photo",
    DIRECT_UPLOAD_PREFIX +
      JSON.stringify({ key, name: "dock.jpg", type: "image/jpeg" })
  );
  return formData;
}

test("the link is signed for the caller's folder and the exact size", async () => {
  const { key, url } = await createDirectUpload(user, 6_000_000);
  assert.match(key, /^incoming\/org-1\/user-1\/[0-9a-f-]{36}$/);
  const params = new URL(url).searchParams;
  assert.equal(params.get("X-Amz-SignedHeaders"), "content-length;host");
  // A checksum of the empty body would make R2 refuse the real one.
  assert.ok(![...params.keys()].some((name) => /checksum/i.test(name)), url);
});

test("no link for an empty or oversized file", async () => {
  for (const bad of [0, -1, 1.5, NaN, MAX_UPLOAD_BYTES + 1]) {
    await assert.rejects(createDirectUpload(user, bad), UploadRejectedError);
  }
});

test("reads back a file sent straight to R2", async () => {
  const file = await readFormFile(form(own), "photo", user);
  assert.equal(file?.name, "dock.jpg");
  assert.equal(file?.type, "image/jpeg");
  assert.deepEqual(new Uint8Array(await file!.arrayBuffer()), bytes);
});

test("a small file in the form is used as it is", async () => {
  const formData = new FormData();
  formData.set("photo", new File([bytes], "a.jpg"));
  assert.equal((await readFormFile(formData, "photo", user))?.name, "a.jpg");
  formData.set("photo", new File([], ""));
  assert.equal(await readFormFile(formData, "photo", user), null);
  assert.equal(await readFormFile(new FormData(), "photo", user), null);
  assert.equal(send.mock.callCount(), 0);
});

test("refuses any key outside the caller's own uploads", async () => {
  for (const key of [
    own.replace("user-1", "user-2"),
    own.replace("org-1", "org-2"),
    "orgs/org-1/jobs/job-1/contract.pdf",
    "incoming/org-1/user-1/../user-2/file",
    undefined,
  ]) {
    await assert.rejects(readFormFile(form(key), "photo", user), /Forbidden/);
  }
  assert.equal(send.mock.callCount(), 0);
});

test("asks for another try when the object is missing or too big", async () => {
  size = MAX_UPLOAD_BYTES + 1;
  await assert.rejects(readFormFile(form(own), "photo", user), UploadRejectedError);
  size = bytes.length;
  send.mock.mockImplementationOnce(async () => {
    throw new NoSuchKey({ message: "gone", $metadata: {} });
  });
  await assert.rejects(readFormFile(form(own), "photo", user), UploadRejectedError);
});
