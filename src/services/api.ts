export const USE_MOCK = true;

const STORAGE_KEY = 'jomshuttle_user';

export type UserRole = 'student' | 'admin';

export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri';

export interface DailySchedule {
  day: DayOfWeek;
  earliestClass: string;
  latestClass: string;
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  reliabilityScore?: number;
  schedule?: DailySchedule[];
}

export type ShuttlePassStatus = 'confirmed' | 'standby' | 'checked_in' | 'cancelled';

export interface ShuttlePass {
  id: string;
  userId: string;
  date: string;
  departureTime: string;
  pickupPoint: string;
  dropoffPoint: string;
  busCode: string;
  seatNumber?: string;
  status: ShuttlePassStatus;
  qrToken: string;
}

export type CustomRideDirection = 'to_campus' | 'return_home';

export interface CustomRideRequest {
  id: string;
  userId: string;
  direction: CustomRideDirection;
  requestedTime: string;
  priority: 'standard';
  createdAt: string;
}

const MOCK_USERS: Record<string, User> = {
  S001: {
    id: 'S001',
    name: 'Aiman Hakim',
    role: 'student',
    reliabilityScore: 98,
    schedule: [
      { day: 'Mon', earliestClass: '08:30 AM', latestClass: '04:30 PM' },
      { day: 'Tue', earliestClass: '08:30 AM', latestClass: '05:00 PM' },
      { day: 'Wed', earliestClass: '09:00 AM', latestClass: '03:30 PM' },
      { day: 'Thu', earliestClass: '08:30 AM', latestClass: '04:30 PM' },
      { day: 'Fri', earliestClass: '08:30 AM', latestClass: '01:00 PM' },
    ],
  },
  S002: {
    id: 'S002',
    name: 'Mei Ling Tan',
    role: 'student',
    reliabilityScore: 92,
    schedule: [
      { day: 'Mon', earliestClass: '10:00 AM', latestClass: '03:00 PM' },
      { day: 'Tue', earliestClass: '10:30 AM', latestClass: '04:00 PM' },
      { day: 'Wed', earliestClass: '10:00 AM', latestClass: '02:30 PM' },
      { day: 'Thu', earliestClass: '11:00 AM', latestClass: '04:30 PM' },
      { day: 'Fri', earliestClass: '10:00 AM', latestClass: '01:30 PM' },
    ],
  },
  ADMIN01: {
    id: 'ADMIN01',
    name: 'University Transport Admin',
    role: 'admin',
  },
};

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    if (USE_MOCK && MOCK_USERS[parsed.id]) {
      return MOCK_USERS[parsed.id];
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function loginUser(id: string, _password?: string): Promise<User> {
  const normalizedId = id.trim().toUpperCase();

  if (!normalizedId) {
    throw new Error('Please enter your Student or Admin ID.');
  }

  if (USE_MOCK) {
    const user = MOCK_USERS[normalizedId];
    if (!user) {
      throw new Error('ID not found. Try S001, S002, or ADMIN01.');
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    return user;
  }

  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: normalizedId, password: _password ?? '' }),
  });

  if (!response.ok) {
    throw new Error('Invalid credentials. Please try again.');
  }

  const user = (await response.json()) as User;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  return user;
}

export function logoutUser(): void {
  localStorage.removeItem(STORAGE_KEY);
}

export async function submitCustomRideRequest(params: {
  userId: string;
  direction: CustomRideDirection;
  requestedTime: string;
}): Promise<CustomRideRequest> {
  if (USE_MOCK) {
    const request: CustomRideRequest = {
      id: `CR-${Date.now()}`,
      userId: params.userId,
      direction: params.direction,
      requestedTime: params.requestedTime,
      priority: 'standard',
      createdAt: new Date().toISOString(),
    };
    return request;
  }

  const response = await fetch('/api/rides/custom', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  if (!response.ok) {
    throw new Error('Failed to submit custom ride request.');
  }

  return (await response.json()) as CustomRideRequest;
}
