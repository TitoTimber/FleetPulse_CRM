import api from './api';

export const authService = {
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data),
  changePassword: (payload) => api.put('/auth/password', payload).then((r) => r.data),
};

export const accountsService = {
  list: (params) => api.get('/accounts', { params }).then((r) => r.data),
  options: () => api.get('/accounts/options').then((r) => r.data),
  get: (id) => api.get(`/accounts/${id}`).then((r) => r.data),
  create: (payload) => api.post('/accounts', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/accounts/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/accounts/${id}`).then((r) => r.data),
};

export const contactsService = {
  list: (params) => api.get('/contacts', { params }).then((r) => r.data),
  get: (id) => api.get(`/contacts/${id}`).then((r) => r.data),
  create: (payload) => api.post('/contacts', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/contacts/${id}`, payload).then((r) => r.data),
  toggleFavorite: (id) => api.patch(`/contacts/${id}/favorite`).then((r) => r.data),
  remove: (id) => api.delete(`/contacts/${id}`).then((r) => r.data),
};

export const leadsService = {
  list: (params) => api.get('/leads', { params }).then((r) => r.data),
  get: (id) => api.get(`/leads/${id}`).then((r) => r.data),
  create: (payload) => api.post('/leads', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/leads/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/leads/${id}`).then((r) => r.data),
  bulkRemove: (ids) => api.post('/leads/bulk-delete', { ids }).then((r) => r.data),
  convert: (id) => api.post(`/leads/${id}/convert`).then((r) => r.data),
  exportCsv: (params) =>
    api.get('/leads/export', { params, responseType: 'blob' }).then((r) => r.data),
};

export const dealsService = {
  list: (params) => api.get('/deals', { params }).then((r) => r.data),
  get: (id) => api.get(`/deals/${id}`).then((r) => r.data),
  create: (payload) => api.post('/deals', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/deals/${id}`, payload).then((r) => r.data),
  reorder: (payload) => api.patch('/deals/reorder', payload).then((r) => r.data),
  remove: (id) => api.delete(`/deals/${id}`).then((r) => r.data),
  addContact: (dealId, payload) =>
    api.post(`/deals/${dealId}/contacts`, payload).then((r) => r.data),
  removeContact: (dealId, contactId) =>
    api.delete(`/deals/${dealId}/contacts/${contactId}`).then((r) => r.data),
};

export const notesService = {
  list: (params) => api.get('/notes', { params }).then((r) => r.data),
  get: (id) => api.get(`/notes/${id}`).then((r) => r.data),
  create: (payload) => api.post('/notes', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/notes/${id}`, payload).then((r) => r.data),
  togglePin: (id) => api.patch(`/notes/${id}/pin`).then((r) => r.data),
  remove: (id) => api.delete(`/notes/${id}`).then((r) => r.data),
};

export const tasksService = {
  list: (params) => api.get('/tasks', { params }).then((r) => r.data),
  get: (id) => api.get(`/tasks/${id}`).then((r) => r.data),
  create: (payload) => api.post('/tasks', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/tasks/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/tasks/${id}`).then((r) => r.data),
};

export const projectsService = {
  list: (params) => api.get('/projects', { params }).then((r) => r.data),
  get: (id) => api.get(`/projects/${id}`).then((r) => r.data),
  create: (payload) => api.post('/projects', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/projects/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/projects/${id}`).then((r) => r.data),
};

export const timeEntriesService = {
  list: (params) => api.get('/time-entries', { params }).then((r) => r.data),
  create: (payload) => api.post('/time-entries', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/time-entries/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/time-entries/${id}`).then((r) => r.data),
};

export const analyticsService = {
  overview: () => api.get('/analytics/overview').then((r) => r.data),
};

export const aiService = {
  status: () => api.get('/ai/status').then((r) => r.data),
  leadSummary: (leadId) => api.post('/ai/lead-summary', { leadId }).then((r) => r.data),
  dealSummary: (dealId) => api.post('/ai/deal-summary', { dealId }).then((r) => r.data),
  generateEmail: (payload) => api.post('/ai/generate-email', payload).then((r) => r.data),
  salesInsights: (prompt = '') =>
    api.post('/ai/sales-insights', { prompt }).then((r) => r.data),
};

export const searchService = {
  search: (q) => api.get('/search', { params: { q } }).then((r) => r.data),
};
