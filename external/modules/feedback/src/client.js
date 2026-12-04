// Page feedback — reader-side script (published with the site, runs on
// every page). Handles the widget's buttons; posts the answer to the
// configured endpoint (data-endpoint) when there is one. No cookies; the
// answer is remembered per page in localStorage so the widget stays closed.
document.addEventListener("click", function (event) {
  var button = event.target && event.target.closest ? event.target.closest(".adoc-feedback button[data-helpful]") : null;
  if (!button) return;
  var box = button.closest(".adoc-feedback");
  var helpful = button.getAttribute("data-helpful") === "yes";
  var page = box.getAttribute("data-page") || location.pathname;
  var endpoint = box.getAttribute("data-endpoint");
  if (endpoint) {
    try {
      fetch(endpoint, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ page: page, helpful: helpful, locale: box.getAttribute("data-locale") }) });
    } catch (e) {}
  }
  try {
    localStorage.setItem("adoc-feedback:" + page, helpful ? "yes" : "no");
  } catch (e) {}
  box.classList.add("is-answered");
  var thanks = box.querySelector(".adoc-feedback-thanks");
  if (thanks) thanks.hidden = false;
});
