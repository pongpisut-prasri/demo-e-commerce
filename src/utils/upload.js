const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');

// shortcut: local disk only; move to object storage before running multiple instances or on an ephemeral filesystem.
const ROOT = path.resolve(process.env.UPLOAD_DIR || 'uploads');
const DIR = path.join(ROOT, 'stores');

const starts = (buf, bytes, at = 0) => buf.subarray(at, at + bytes.length).equals(Buffer.from(bytes));

// File type comes from the content itself, never from the client's header or filename.
const detect = (buf) => {
  if (starts(buf, [0xff, 0xd8, 0xff])) return 'jpg';
  if (starts(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts(buf, Buffer.from('RIFF')) && starts(buf, Buffer.from('WEBP'), 8)) return 'webp';
  return null;
};

// Saves under a random name and returns the public URL path.
const save = async (buf, ext) => {
  await fs.mkdir(DIR, { recursive: true });
  const name = `${randomUUID()}.${ext}`;
  await fs.writeFile(path.join(DIR, name), buf);
  return `/uploads/stores/${name}`;
};

const remove = async (url) => {
  if (url) await fs.rm(path.join(DIR, path.basename(url)), { force: true });
};

module.exports = { ROOT, detect, save, remove };
