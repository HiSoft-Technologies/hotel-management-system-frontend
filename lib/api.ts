import type {
  AuthSession,
  BarTransaction,
  CheckIn,
  CheckOut,
  CheckOutPenalties,
  ConferenceHallBooking,
  DashboardResponse,
  DepartmentExpense,
  ExpenseCategory,
  Guest,
  GymSubscription,
  GymSubscriptionType,
  LoginResponse,
  GymPolicy,
  LateCheckoutPolicy,
  Paginated,
  RestaurantFoodPurchase,
  RestaurantMenu,
  RestaurantSale,
  Room,
  RoomsResponse,
  RoomType,
  SpaAppointment,
  SpaService,
  SwimmingPoolSession,
  SwimmingPoolSessionsResponse,
  User,
} from "./types";

const BASE_URL = "/api";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

function jsonHeaders(): Record<string, string> {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { ...jsonHeaders(), ...(options.headers ?? {}) },
    credentials: "include",
    cache: "no-store",
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let body: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }

  if (!res.ok) {
    if (
      res.status === 401 &&
      typeof window !== "undefined" &&
      !path.startsWith("/login")
    ) {
      clearSession();
      window.location.href = "/login";
    }

    const fields = typeof body === "object" && body !== null && "errors" in body
      ? Object.entries((body as { errors?: Record<string, string[]> }).errors ?? {})
          .map(([field, messages]) => `${field}: ${messages.join(" ")}`).join(" ")
      : "";
    const message = fields || (
      typeof body === "object" && body !== null && "message" in body
        ? String((body as { message: unknown }).message)
        : `Request failed (${res.status})`
    );
    throw new ApiError(message, res.status);
  }

  return body as T;
}

function list<T>(path: string) {
  return request<Paginated<T>>(path);
}

type QueryParams = Record<string, string | number | undefined>;

function withQuery(path: string, params: QueryParams = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") {
      qs.set(key, String(value));
    }
  }
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

async function listAll<T>(path: string): Promise<Paginated<T>> {
  const sep = path.includes("?") ? "&" : "?";
  const first = await request<Paginated<T>>(`${path}${sep}per_page=500`);
  const lastPage = first.meta?.last_page ?? 1;
  if (lastPage <= 1) return first;

  const remaining = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      request<Paginated<T>>(`${path}${sep}per_page=500&page=${i + 2}`)
    )
  );

  const data = [...first.data];
  for (const page of remaining) {
    data.push(...page.data);
  }
  return { ...first, data };
}

export interface PageMeta {
  total: number;
  currentPage: number;
  lastPage: number;
}

export function pageMeta<T>(res: Paginated<T>): PageMeta {
  return {
    total: res.meta?.total ?? 0,
    currentPage: res.meta?.current_page ?? 1,
    lastPage: res.meta?.last_page ?? 1,
  };
}

export const api = {
  // Auth
  login(payload: { email: string; password: string }) {
    return request<LoginResponse>("/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  logout() {
    return request<void>("/logout", { method: "POST" });
  },

  async me() {
    const response = await request<User | { data: User }>("/user");
    return "data" in response ? response.data : response;
  },

  // Dashboard
  dashboard: (params: { start?: string; end?: string } = {}) =>
    request<DashboardResponse>(withQuery("/dashboard", params)),

  // Rooms
  rooms: (params: {
    page?: number;
    per_page?: number;
    room_type?: string;
    occupancy_status?: string;
    floor?: string;
    search?: string;
  } = {}) => {
    const qs = new URLSearchParams({ per_page: String(params.per_page ?? 10) });
    if (params.page) qs.set("page", String(params.page));
    if (params.room_type) qs.set("room_type", params.room_type);
    if (params.occupancy_status)
      qs.set("occupancy_status", params.occupancy_status);
    if (params.floor) qs.set("floor", params.floor);
    if (params.search) qs.set("search", params.search);
    return request<RoomsResponse>(`/rooms?${qs.toString()}`);
  },

  roomTypes: () => listAll<RoomType>("/room-types"),
  createRoom: async (payload: Partial<Room>) => {
    const res = await request<{ data: Room }>("/rooms", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  createRoomType: async (payload: Partial<RoomType>) => {
    const res = await request<{ data: RoomType }>("/room-types", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  updateRoomType: async (id: number, payload: Partial<RoomType>) => {
    const res = await request<{ data: RoomType }>(`/room-types/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  deleteRoomType: (id: number) =>
    request<void>(`/room-types/${id}`, { method: "DELETE" }),

  // Guests
  guests: (params: { page?: number; search?: string } = {}) =>
    list<Guest>(withQuery("/guests", params)),
  guestsAll: () => listAll<Guest>("/guests"),
  createGuest: async (payload: Partial<Guest>) => {
    const res = await request<{ data: Guest }>("/guests", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  // Check-in / check-out
  checkIns: (params: { page?: number } = {}) =>
    list<CheckIn>(withQuery("/check-ins", params)),
  allCheckIns: () => listAll<CheckIn>("/check-ins"),
  createCheckIn: (payload: Record<string, unknown>) =>
    request<CheckIn>("/check-ins", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  checkOuts: (params: { page?: number } = {}) =>
    list<CheckOut>(withQuery("/check-outs", params)),
  allCheckOuts: () => listAll<CheckOut>("/check-outs"),
  createCheckOut: async (payload: Record<string, unknown>) => {
    const res = await request<{ data: CheckOut }>("/check-outs", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  createCheckOutPenalty: async (payload: { check_out_id: number }) => {
    const res = await request<{ data: CheckOutPenalties }>(
      "/check-out-penalties",
      { method: "POST", body: JSON.stringify(payload) }
    );
    return res.data;
  },

  // Restaurant
  restaurantMenus: (params: { page?: number; search?: string } = {}) =>
    list<RestaurantMenu>(withQuery("/restaurant-menus", params)),
  restaurantSales: (params: { page?: number; search?: string } = {}) =>
    list<RestaurantSale>(withQuery("/restaurant-sales", params)),
  restaurantFoodPurchases: (params: { page?: number; search?: string } = {}) =>
    list<RestaurantFoodPurchase>(
      withQuery("/restaurant-food-purchases", params)
    ),
  restaurantMenusAll: () => listAll<RestaurantMenu>("/restaurant-menus"),
  createRestaurantMenu: async (payload: Partial<RestaurantMenu>) => {
    const res = await request<{ data: RestaurantMenu }>("/restaurant-menus", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  createRestaurantSale: async (payload: Partial<RestaurantSale>) => {
    const res = await request<{ data: RestaurantSale }>("/restaurant-sales", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  verifyRestaurantSale: async (id: number) => {
    const res = await request<{ data: RestaurantSale }>(
      `/restaurant-sales/${id}/verify`,
      { method: "POST" }
    );
    return res.data;
  },
  createRestaurantFoodPurchase: async (
    payload: Partial<RestaurantFoodPurchase>
  ) => {
    const res = await request<{ data: RestaurantFoodPurchase }>(
      "/restaurant-food-purchases",
      { method: "POST", body: JSON.stringify(payload) }
    );
    return res.data;
  },
  verifyRestaurantFoodPurchase: async (id: number) => {
    const res = await request<{ data: RestaurantFoodPurchase }>(
      `/restaurant-food-purchases/${id}/verify`,
      { method: "POST" }
    );
    return res.data;
  },

  // Bar
  barSales: (params: { page?: number; search?: string } = {}) =>
    list<BarTransaction>(withQuery("/bar-sales", params)),
  barPurchases: (params: { page?: number; search?: string } = {}) =>
    list<BarTransaction>(withQuery("/bar-purchases", params)),
  createBarSale: async (payload: Partial<BarTransaction>) => {
    const res = await request<{ data: BarTransaction }>("/bar-sales", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  verifyBarSale: async (id: number) => {
    const res = await request<{ data: BarTransaction }>(`/bar-sales/${id}/verify`, {
      method: "POST",
    });
    return res.data;
  },
  createBarPurchase: async (payload: Partial<BarTransaction>) => {
    const res = await request<{ data: BarTransaction }>("/bar-purchases", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  verifyBarPurchase: async (id: number) => {
    const res = await request<{ data: BarTransaction }>(
      `/bar-purchases/${id}/verify`,
      { method: "POST" }
    );
    return res.data;
  },

  // Gym
  gymSubscriptions: (params: {
    page?: number;
    search?: string;
    type?: string;
  } = {}) => list<GymSubscription>(withQuery("/gym-subscriptions", params)),
  gymSubscriptionTypes: () =>
    listAll<GymSubscriptionType>("/gym-subscription-types"),
  createGymSubscriptionType: async (payload: Partial<GymSubscriptionType>) => {
    const res = await request<{ data: GymSubscriptionType }>("/gym-subscription-types", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  updateGymSubscriptionType: async (id: number, payload: Partial<GymSubscriptionType>) => {
    const res = await request<{ data: GymSubscriptionType }>(`/gym-subscription-types/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  createGymSubscription: async (payload: Partial<GymSubscription>) => {
    const res = await request<{ data: GymSubscription }>("/gym-subscriptions", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  verifyGymSubscription: async (id: number) => {
    const res = await request<{ data: GymSubscription }>(`/gym-subscriptions/${id}/verify`, {
      method: "POST",
    });
    return res.data;
  },

  // Spa
  spaServices: () => listAll<SpaService>("/spa-services"),
  spaAppointments: (params: {
    page?: number;
    search?: string;
    service?: string;
  } = {}) => list<SpaAppointment>(withQuery("/spa-appointments", params)),
  createSpaAppointment: async (payload: Partial<SpaAppointment>) => {
    const res = await request<{ data: SpaAppointment }>("/spa-appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  createSpaService: async (payload: Partial<SpaService>) => {
    const res = await request<{ data: SpaService }>("/spa-services", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  // Pool
  swimmingPoolSessions: (params: { page?: number; search?: string } = {}) =>
    request<SwimmingPoolSessionsResponse>(
      withQuery("/swimming-pool-sessions", params)
    ),
  createSwimmingPoolSession: async (
    payload: Partial<SwimmingPoolSession>
  ) => {
    const res = await request<{ data: SwimmingPoolSession }>(
      "/swimming-pool-sessions",
      { method: "POST", body: JSON.stringify(payload) }
    );
    return res.data;
  },

  // Conference
  conferenceHallBookings: (params: { page?: number; search?: string } = {}) =>
    list<ConferenceHallBooking>(withQuery("/conference-hall-bookings", params)),
  createConferenceHallBooking: async (
    payload: Partial<ConferenceHallBooking>
  ) => {
    const res = await request<{ data: ConferenceHallBooking }>(
      "/conference-hall-bookings",
      { method: "POST", body: JSON.stringify(payload) }
    );
    return res.data;
  },

  // Users (admin)
  users: (params: { page?: number; search?: string } = {}) =>
    list<User>(withQuery("/users", params)),
  allUsers: () => listAll<User>("/users"),
  createUser: async (payload: Partial<User> & { password?: string }) => {
    const res = await request<{ data: User }>("/users", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  updateUser: async (
    id: number,
    payload: Partial<User> & { password?: string }
  ) => {
    const res = await request<{ data: User }>(`/users/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  deleteUser: (id: number) =>
    request<void>(`/users/${id}`, { method: "DELETE" }),
  archiveRecord: (resource: string, id: number, reason: string) =>
    request<void>(`/${resource}/${id}`, {
      method: "DELETE",
      body: JSON.stringify({ reason }),
    }),

  // Department expenses and the shared category list
  expenseCategories: () => list<ExpenseCategory>("/expense-categories"),
  createExpenseCategory: async (name: string) => {
    const res = await request<{ data: ExpenseCategory }>("/expense-categories", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
    return res.data;
  },
  departmentExpenses: (params: { page?: number; department?: string } = {}) =>
    list<DepartmentExpense>(withQuery("/department-expenses", params)),
  createDepartmentExpense: async (payload: Partial<DepartmentExpense>) => {
    const res = await request<{ data: DepartmentExpense }>("/department-expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    return res.data;
  },
  lateCheckoutPolicy: async () => {
    const res = await request<{ data: LateCheckoutPolicy }>("/organization-settings/late-checkout");
    return res.data;
  },
  updateLateCheckoutPolicy: async (policy: LateCheckoutPolicy) => {
    const res = await request<{ data: LateCheckoutPolicy }>("/organization-settings/late-checkout", {
      method: "PUT",
      body: JSON.stringify(policy),
    });
    return res.data;
  },
  departmentApprovers: async () => {
    const res = await request<{ data: Record<string, number[]> }>("/organization-settings/department-approvers");
    return res.data;
  },
  updateDepartmentApprovers: async (approvers: Record<string, number[]>) => {
    const res = await request<{ data: Record<string, number[]> }>("/organization-settings/department-approvers", {
      method: "PUT",
      body: JSON.stringify({ approvers }),
    });
    return res.data;
  },
  gymPolicy: async () => {
    const res = await request<{ data: GymPolicy }>("/organization-settings/gym");
    return res.data;
  },
  updateGymPolicy: async (policy: GymPolicy) => {
    const res = await request<{ data: GymPolicy }>("/organization-settings/gym", {
      method: "PUT",
      body: JSON.stringify(policy),
    });
    return res.data;
  },
  hotelCurrency: async () => {
    const res = await request<{ data: { currency: string } }>("/organization-settings/currency");
    return res.data.currency;
  },
  updateHotelCurrency: async (currency: string) => {
    const res = await request<{ data: { currency: string } }>("/organization-settings/currency", {
      method: "PUT",
      body: JSON.stringify({ currency }),
    });
    return res.data.currency;
  },
  auditLogs: (params: { page?: number; per_page?: number; subject_type?: string; subject_id?: string; event?: string } = {}) =>
    list<Record<string, unknown>>(withQuery("/audit-logs", params)),
};

// --- Auth session helpers -------------------------------------------------

export function getSession(): AuthSession {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem("hms_session");
    return raw ? (JSON.parse(raw) as AuthSession) : {};
  } catch {
    return {};
  }
}

export function saveSession(session: AuthSession) {
  if (typeof window === "undefined") return;
  // Only non-sensitive profile info is kept client-side; the auth token
  // lives in an httpOnly cookie set by the backend.
  localStorage.setItem("hms_session", JSON.stringify({ user: session.user }));
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem("hms_session");
}

export { BASE_URL };
