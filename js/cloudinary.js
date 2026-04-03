/* global $u */
(function () {
  // 1) Create a Cloudinary account
  // 2) In Cloudinary → Settings → Upload → enable unsigned uploads
  // 3) Create an UPLOAD PRESET (unsigned)
  // 4) Paste values below
  const CLOUD_NAME = "dsvvnbklf";
  const UPLOAD_PRESET = "k4qciatq";

  function isConfigured() {
    return (
      CLOUD_NAME &&
      UPLOAD_PRESET &&
      !String(CLOUD_NAME).includes("PASTE_") &&
      !String(UPLOAD_PRESET).includes("PASTE_")
    );
  }

  async function uploadImageFile(file, { folder = "food-delivery", publicId = "" } = {}) {
    if (!isConfigured()) {
      throw new Error("Cloudinary not configured. Set CLOUD_NAME and UPLOAD_PRESET in js/cloudinary.js.");
    }
    if (!file) throw new Error("No file selected");
    if (!file.type?.startsWith("image/")) throw new Error("Only image files are allowed");

    const url = `https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`;
    const form = new FormData();
    form.append("file", file);
    form.append("upload_preset", UPLOAD_PRESET);
    if (folder) form.append("folder", folder);
    if (publicId) form.append("public_id", publicId);

    const res = await fetch(url, { method: "POST", body: form });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || "Cloudinary upload failed");
    }
    return {
      url: data.secure_url || data.url,
      publicId: data.public_id,
      width: data.width,
      height: data.height,
      format: data.format,
      bytes: data.bytes,
    };
  }

  window.cloudinaryApi = { uploadImageFile, isConfigured };
})();

