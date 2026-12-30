import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { S3Client } from "@aws-sdk/client-s3";
import { putJobObject } from "./r2";
import {
  assertAllowedImageUpload,
  assertAllowedUpload,
  detectMimeType,
  readCheckedUpload,
  UploadRejectedError,
} from "./upload-check";

const latin1 = (text: string) => Buffer.from(text, "latin1");

/** ISO media header: size, "ftyp", main brand, version, compatible brands. */
function ftyp(major: string, ...compatible: string[]): Buffer {
  const body = latin1(`ftyp${major}\0\0\0\0${compatible.join("")}`);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(body.length + 4);
  return Buffer.concat([size, body, Buffer.alloc(32)]);
}

function upload(bytes: Buffer | string, type: string, name = "file"): File {
  const data = typeof bytes === "string" ? latin1(bytes) : bytes;
  return new File([new Uint8Array(data)], name, { type });
}

const JPEG = latin1("\xff\xd8\xff\xe0\0\x10JFIF");
const PDF = latin1("%PDF-1.7\n1 0 obj");

const real: [string, Buffer, string][] = [
  ["PDF", PDF, "application/pdf"],
  ["PDF after a byte-order mark", latin1("\xef\xbb\xbf\r\n%PDF-1.4"), "application/pdf"],
  ["JPEG", JPEG, "image/jpeg"],
  ["PNG", latin1("\x89PNG\r\n\x1a\n\0\0\0\rIHDR"), "image/png"],
  ["GIF87a", latin1("GIF87a\x01\0"), "image/gif"],
  ["GIF89a", latin1("GIF89a\x01\0"), "image/gif"],
  ["WebP", latin1("RIFF\x24\0\0\0WEBPVP8 "), "image/webp"],
  ["iPhone HEIC", ftyp("heic", "mif1", "MiHB", "heic"), "image/heic"],
  ["10-bit HEIC", ftyp("heix", "mif1"), "image/heic"],
  ["HEIC listed as compatible", ftyp("mif1", "heic"), "image/heic"],
  ["plain HEIF", ftyp("mif1", "miaf"), "image/heif"],
];

for (const [label, bytes, mimeType] of real) {
  test(`accepts ${label}`, async () => {
    assert.equal(detectMimeType(bytes), mimeType);
    const checked = await readCheckedUpload(upload(bytes, mimeType));
    assert.equal(checked.mimeType, mimeType);
    assert.deepEqual(checked.body, bytes);
  });
}

const fake: [string, Buffer | string][] = [
  ["HTML", "<!doctype html><script>alert(1)</script>"],
  ["SVG", '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'],
  ["HTML with a PDF header inside", "<html>%PDF-1.7</html>"],
  ["a Windows program", "MZ\x90\0\x03"],
  ["a zip", "PK\x03\x04"],
  ["an MP4 video", ftyp("isom", "mp42")],
  ["a MOV video", ftyp("qt  ", "qt  ")],
  ["AVIF", ftyp("avif", "mif1", "miaf")],
  ["a RIFF audio file", "RIFF\x24\0\0\0WAVEfmt "],
  ["two bytes", "\xff\xd8"],
];

for (const [label, bytes] of fake) {
  test(`refuses ${label} whatever type the browser claims`, async () => {
    for (const type of ["image/png", "image/heic", "application/pdf"]) {
      await assert.rejects(
        readCheckedUpload(upload(bytes, type)),
        UploadRejectedError
      );
    }
  });
}

test("refuses a PDF sent as a photo", async () => {
  await assert.rejects(readCheckedUpload(upload(PDF, "image/jpeg")), /really a PDF/);
});

test("still refuses empty, oversized and unlisted files", () => {
  const big = upload(JPEG, "image/jpeg");
  Object.defineProperty(big, "size", { value: 20 * 1024 * 1024 + 1 });
  assert.throws(() => assertAllowedUpload(upload("", "image/png")), /Choose a file/);
  assert.throws(() => assertAllowedUpload(big), /20 MB or smaller/);
  assert.throws(() => assertAllowedUpload(upload("<svg/>", "image/svg+xml")), /Only PDF and image/);
  assert.throws(() => assertAllowedImageUpload(upload(PDF, "application/pdf")), /Only image files/);
});

test("storage gets the detected type, and nothing when the file is fake", async (t) => {
  const env = {
    R2_ACCOUNT_ID: "test",
    R2_ACCESS_KEY_ID: "test",
    R2_SECRET_ACCESS_KEY: "test",
    R2_BUCKET_NAME: "test",
  };
  const before = { ...process.env };
  Object.assign(process.env, env);
  const send = mock.method(S3Client.prototype, "send", async () => ({}));
  t.after(() => {
    process.env = before;
    send.mock.restore();
  });

  const target = { orgId: "org", jobId: "job", documentId: "doc" };
  const stored = await putJobObject({
    ...target,
    file: upload(JPEG, "image/png", "dock photo.png"),
  });
  assert.equal(stored.mimeType, "image/jpeg");
  assert.equal(stored.storageKey, "org/jobs/job/doc-dock_photo.png");
  const [command] = send.mock.calls[0].arguments as unknown as [
    { input: { ContentType: string } },
  ];
  assert.equal(command.input.ContentType, "image/jpeg");

  await assert.rejects(
    putJobObject({ ...target, file: upload("<html>", "image/png") }),
    UploadRejectedError
  );
  assert.equal(send.mock.callCount(), 1);
});
