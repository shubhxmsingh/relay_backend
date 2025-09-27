const normalizeBaseUrl = (value) => {
  if (!value) {
    return "";
  }

  const trimmed = String(value).trim();
  if (!trimmed) {
    return "";
  }

  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
};

const getDefaultBase = () => {
  return (
    normalizeBaseUrl(process.env.API_BASE_URL) ||
    normalizeBaseUrl(process.env.BASE_URL) ||
    "http://localhost:5000/"
  );
};

const API_BASE_URL =
  normalizeBaseUrl(process.env.API_BASE_URL) || getDefaultBase();

const getApiUrl = (path = "") => {
  const base = API_BASE_URL || getDefaultBase();
  const trimmedPath = String(path || "").replace(/^\/+/g, "");
  if (!trimmedPath) {
    return base.replace(/\/+$/g, "/");
  }
  return `${base}${trimmedPath}`;
};

module.exports = {
  API_BASE_URL,
  getApiUrl,
  normalizeBaseUrl,
};
