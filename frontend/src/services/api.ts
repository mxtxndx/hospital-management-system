import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.PROD ? "/api" : "http://localhost:3000");

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Add token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  login: (email: string, password: string, otp?: string) =>
    api.post("/auth/login", { email, password, otp }),
  register: (email: string, password: string, name: string, role: string) =>
    api.post("/auth/register", { email, password, name, role }),
};

export const patientsAPI = {
  create: (data: any) => api.post("/patients", data),
  getAll: (skip = 0, take = 10) =>
    api.get("/patients", { params: { skip, take } }),
  getById: (id: string) => api.get(`/patients/${id}`),
  update: (id: string, data: any) => api.put(`/patients/${id}`, data),
  delete: (id: string) => api.delete(`/patients/${id}`),
};

export const doctorsAPI = {
  getAll: () => api.get("/doctors"),
  getById: (id: string) => api.get(`/doctors/${id}`),
  create: (data: any) => api.post("/doctors", data),
  update: (id: string, data: any) => api.put(`/doctors/${id}`, data),
};

export const appointmentsAPI = {
  getAll: () => api.get("/appointments"),
  getById: (id: string) => api.get(`/appointments/${id}`),
  create: (data: any) => api.post("/appointments", data),
  updateStatus: (id: string, status: string) =>
    api.patch(`/appointments/${id}/status`, { status }),
};

export const medicalRecordsAPI = {
  getAll: () => api.get("/medical-records"),
  getById: (id: string) => api.get(`/medical-records/${id}`),
  getByPatient: (patientId: string) =>
    api.get(`/medical-records/patient/${patientId}`),
  create: (data: any) => api.post("/medical-records", data),
};

export const billingAPI = {
  getAll: () => api.get("/billing"),
  getById: (id: string) => api.get(`/billing/${id}`),
  getByPatient: (patientId: string) => api.get(`/billing/patient/${patientId}`),
  create: (data: any) => api.post("/billing", data),
  recordPayment: (
    id: string,
    amount: number,
    method = "CASH",
    reference?: string,
  ) => api.patch(`/billing/${id}/payment`, { amount, method, reference }),
};

export const inventoryAPI = {
  getAll: () => api.get("/inventory"),
  getLowStock: () => api.get("/inventory/low-stock"),
  getById: (id: string) => api.get(`/inventory/${id}`),
  create: (data: any) => api.post("/inventory", data),
  updateStock: (id: string, quantity: number) =>
    api.patch(`/inventory/${id}/stock`, { quantity }),
};

export const usersAPI = {
  getAll: () => api.get("/users"),
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      error.config?.url !== "/auth/login" &&
      localStorage.getItem("access_token") &&
      error.config?.headers?.Authorization ===
        "Bearer " + localStorage.getItem("access_token")
    ) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
      window.location.replace("/login");
    }
    return Promise.reject(error);
  },
);
export default api;
