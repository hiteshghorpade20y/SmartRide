import axios from "axios";

const baseURL = (import.meta.env.VITE_API_URL || "http://localhost:4000") + "/api";

export const api = axios.create({ baseURL });

export const getStatus = () => api.get("/device/status").then((r) => r.data);
export const getEvents = (params) => api.get("/events", { params }).then((r) => r.data);
export const ackEvent = (id) => api.post(`/events/${id}/acknowledge`).then((r) => r.data);
export const sendCommand = (command) => api.post("/device/commands", { command }).then((r) => r.data);
export const getTelemetry = (params) => api.get("/telemetry", { params }).then((r) => r.data);
export const getSessions = (params) => api.get("/sessions", { params }).then((r) => r.data);
export const getSession = (id) => api.get(`/sessions/${id}`).then((r) => r.data);
export const getConfig = () => api.get("/config").then((r) => r.data);
export const putConfig = (body) => api.put("/config", body).then((r) => r.data);
export const getSummary = (range) => api.get("/stats/summary", { params: { range } }).then((r) => r.data);
