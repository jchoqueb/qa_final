// Cliente HTTP de Booking API hacia Inventory API.
// Concentra las llamadas del consumidor en un único punto, lo que permite
// verificarlas con pruebas de contrato (Pact) sin levantar Booking completo.
// Si el cuerpo de la respuesta no es JSON válido, la promesa se rechaza.
function createInventoryClient(baseUrl) {
  async function call(method, path) {
    const response = await fetch(`${baseUrl}${path}`, { method });
    const body = await response.json();
    return { ok: response.ok, status: response.status, body };
  }

  return {
    getAvailability: (roomId) => call("GET", `/rooms/${encodeURIComponent(roomId)}/availability`),
    reserveRoom: (roomId) => call("POST", `/rooms/${encodeURIComponent(roomId)}/reserve`)
  };
}

module.exports = { createInventoryClient };
