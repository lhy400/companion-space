/* 文件存储能力：复用平台官方 SDK（_tiana/sdk/files.js），
 * 与 bootstrap 一致地携带 X-Tiana-Bootstrap / CSRF 请求头。
 * 不依赖 window.tiana 全局，避免隔离环境读不到的问题。 */

const BASE = new URL('_tiana/file-storage', new URL('.', location.href)).href;
const SDK_URL = new URL('_tiana/sdk/files.js', new URL('.', location.href)).href;
const enc = (s) => encodeURIComponent(String(s));

let clientPromise = null;

function fileRequest(url, init = {}) {
  const headers = new Headers(init.headers);
  headers.set('X-Tiana-Bootstrap', '1');
  headers.set('X-Request-ID', 'req-' + crypto.randomUUID());
  const proof = document.cookie.split('; ').find((i) => i.startsWith('__Host-tiana_site_csrf='));
  if (proof) headers.set('X-CSRF-Token', decodeURIComponent(proof.split('=').slice(1).join('=')));
  return fetch(url, { ...init, headers });
}

async function client() {
  if (clientPromise) return clientPromise;
  clientPromise = (async () => {
    const mod = await import(/* @vite-ignore */ SDK_URL);
    const c = mod.createTianaFiles({ apiBaseUrl: BASE, request: fileRequest });
    await c.ready();
    return c;
  })();
  return clientPromise;
}

export function filesSupported() { return true; }
export function filesApi() { return null; }

/* 图片绑定：拿到授权 URL 直接设为 src，成功后恢复显示；失败回退授权下载链 */
export async function bindImage(imgEl, path) {
  if (!imgEl || !path) return;
  try {
    const c = await client();
    imgEl.style.display = '';
    imgEl.src = await c.getUrl(path);
  } catch {
    imgEl.onerror = () => { imgEl.style.opacity = '0.4'; };
  }
}

/* 上传文件，返回记录 {path,...} */
export async function uploadFile(path, file) {
  const c = await client();
  await c.put(path, file, { overwrite: true });
  return { path, name: file.name, size: file.size, content_type: file.type };
}

/* 授权 URL（视频播放 / 文件下载） */
export async function fileUrl(path) {
  try {
    const c = await client();
    return await c.getUrl(path);
  } catch {
    return BASE + '/metadata?path=' + enc(path);
  }
}

/* 通用文件选择器（单选，返回单个 File） */
export function pickFile(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.style.display = 'none';
    document.body.append(input);
    input.onchange = () => {
      const f = input.files?.[0] || null;
      input.remove();
      resolve(f);
    };
    input.click();
  });
}

/* 多选文件选择器，返回 File 数组；multiple 关闭时退化为单选 */
export function pickFiles(accept, multiple = true) {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    if (multiple) input.multiple = true;
    input.style.display = 'none';
    document.body.append(input);
    input.onchange = () => {
      const files = Array.from(input.files || []);
      input.remove();
      resolve(files);
    };
    input.click();
  });
}
