import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEMO_UPLOADS_OFF_NOTICE,
  fileUploadDisabledMessage,
  photoUploadDisabledMessage,
} from "./upload-notice";

describe("upload disabled notices", () => {
  it("uses the friendly demo copy on the public demo", () => {
    assert.equal(fileUploadDisabledMessage(true), DEMO_UPLOADS_OFF_NOTICE);
    assert.equal(photoUploadDisabledMessage(true), DEMO_UPLOADS_OFF_NOTICE);
  });

  it("keeps the real-org copy when uploads are unavailable", () => {
    assert.match(fileUploadDisabledMessage(false), /not available right now/);
    assert.equal(
      photoUploadDisabledMessage(false),
      "Photo uploads are not available right now."
    );
  });
});
