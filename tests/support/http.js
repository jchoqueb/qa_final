// Cliente HTTP mínimo para las pruebas: devuelve status y cuerpo parseado.
async function request(method, url, body, { timeoutMs } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers["content-type"] = "application/json";
    options.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  if (timeoutMs) options.signal = AbortSignal.timeout(timeoutMs);

  const response = await fetch(url, options);
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch (_error) {
    json = undefined;
  }
  return { status: response.status, body: json, text };
}

const get = (url, opts) => request("GET", url, undefined, opts);
const post = (url, body, opts) => request("POST", url, body, opts);

module.exports = { request, get, post };
