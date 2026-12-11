export default {
  async fetch(request) {
    const url = new URL(request.url);
    const target = new URL(url.pathname + url.search, "https://teacher-feedback-form.onrender.com");
    return fetch(new Request(target, request));
  },
};