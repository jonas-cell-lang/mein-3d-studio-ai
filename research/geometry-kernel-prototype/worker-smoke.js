const result = document.querySelector("#result");
const worker = new Worker(new URL("./kernel-worker.js", import.meta.url), { type: "module" });
const timeout = setTimeout(() => {
  result.dataset.status = "failed";
  result.textContent = JSON.stringify({ message: "OCCT worker timed out after 90 seconds." });
  worker.terminate();
}, 90000);
worker.addEventListener("message", (event) => {
  clearTimeout(timeout);
  result.dataset.status = event.data.status;
  result.textContent = JSON.stringify(event.data);
  worker.terminate();
});
worker.addEventListener("error", (event) => {
  clearTimeout(timeout);
  result.dataset.status = "failed";
  result.textContent = JSON.stringify({
    message: event.message || "Worker failed",
    filename: event.filename || "",
    line: event.lineno || 0,
    column: event.colno || 0
  });
  event.preventDefault();
  worker.terminate();
});
worker.addEventListener("messageerror", () => {
  clearTimeout(timeout);
  result.dataset.status = "failed";
  result.textContent = JSON.stringify({ message: "Worker message could not be deserialized." });
  worker.terminate();
});
worker.postMessage({ type: "run" });
