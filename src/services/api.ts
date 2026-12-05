export const USE_MOCK = true;

const STORAGE_KEY = 'jomshuttle_user';
const RSVP_STORAGE_PREFIX = 'jomshuttle_rsvp_';
const CARPOOL_STORAGE_PREFIX = 'jomshuttle_carpool_';
const CHECKIN_STORAGE_PREFIX = 'jomshuttle_checkin_';
const REGISTERED_STUDENTS_KEY = 'jomshuttle_registered_students';
const ADMIN_DISPATCH_KEY = 'jomshuttle_admin_dispatch';

export type UserRole = 'student' | 'admin';
export type PortalSyncStatus = 'synced' | 'pending';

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
  portalSyncStatus?: PortalSyncStatus;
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

export type RideDirection = 'toCampus' | 'returnHome';
export type RsvpStatus = 'unconfirmed' | 'confirmed' | 'skipped' | 'released';
export type BookingType = 'synced' | 'custom';
export type SeatAllocationStatus = 'priority' | 'full_standby';
export type BoardingStatus = 'reserved' | 'boarded' | 'no_show';

export interface DirectionRsvpState {
  status: RsvpStatus;
  bookingType: BookingType;
  assignedSlot: string;
  predictedBoardingTime: string;
  seatStatus: SeatAllocationStatus;
  aiReason: string;
  boardingStatus: BoardingStatus;
}

export interface UserRsvpBundle {
  toCampus: DirectionRsvpState;
  returnHome: DirectionRsvpState;
}

export interface CarpoolMatch {
  id: string;
  driverName: string;
  verified: boolean;
  departureTime: string;
  seatsLeft: number;
  fuelSplit: string;
  requested: boolean;
}

export interface CheckInSimState {
  shuttleCode: string;
  seatsFilled: number;
  seatsTotal: number;
  standbyReleased: number;
  studentStatus: BoardingStatus;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

const MOCK_USERS: Record<string, User> = {
  S001: {
    id: 'S001',
    name: 'Aiman Hakim',
    role: 'student',
    reliabilityScore: 98,
    portalSyncStatus: 'synced',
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
    portalSyncStatus: 'synced',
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

function getCustomRegisteredStudents(): User[] {
  try {
    const raw = localStorage.getItem(REGISTERED_STUDENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as User[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getAllUsersMap(): Record<string, User> {
  const map: Record<string, User> = { ...MOCK_USERS };
  for (const student of getCustomRegisteredStudents()) {
    map[student.id.toUpperCase()] = student;
  }
  return map;
}

export function getAllStudents(): User[] {
  const presets = Object.values(MOCK_USERS).filter((u) => u.role === 'student');
  const registered = getCustomRegisteredStudents();
  return [...presets, ...registered];
}

export function getExtraShuttleDispatched(): boolean {
  try {
    return localStorage.getItem(ADMIN_DISPATCH_KEY) === 'true';
  } catch {
    return false;
  }
}

export async function approveExtraShuttleDispatch(): Promise<boolean> {
  if (USE_MOCK) {
    localStorage.setItem(ADMIN_DISPATCH_KEY, 'true');
    return true;
  }

  const response = await fetch('/api/admin/dispatch-extra', {
    method: 'POST',
  });
  if (!response.ok) throw new Error('Failed to dispatch extra shuttle.');
  return true;
}

export async function registerStudent(input: {
  id: string;
  name: string;
}): Promise<User> {
  const normalizedId = input.id.trim().toUpperCase();
  const cleanName = input.name.trim();

  if (!normalizedId) {
    throw new Error('Student ID is required.');
  }
  if (!cleanName) {
    throw new Error('Full Name is required.');
  }

  const allUsers = getAllUsersMap();
  if (allUsers[normalizedId]) {
    throw new Error(`ID "${normalizedId}" is already registered.`);
  }

  const newStudent: User = {
    id: normalizedId,
    name: cleanName,
    role: 'student',
    reliabilityScore: 100,
    portalSyncStatus: 'pending',
    schedule: [],
  };

  if (USE_MOCK) {
    const existing = getCustomRegisteredStudents();
    localStorage.setItem(
      REGISTERED_STUDENTS_KEY,
      JSON.stringify([...existing, newStudent])
    );
    return newStudent;
  }

  const response = await fetch('/api/admin/students', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(newStudent),
  });
  if (!response.ok) throw new Error('Failed to register student.');
  return (await response.json()) as User;
}

export function getTomorrowSchedule(user: User): DailySchedule {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const jsDay = tomorrow.getDay(); // 0 = Sun, 1 = Mon ... 5 = Fri, 6 = Sat
  const targetDay: DayOfWeek =
    jsDay >= 1 && jsDay <= 5 ? WEEKDAYS[jsDay - 1] : 'Mon';

  const found = user.schedule?.find((s) => s.day === targetDay);
  if (found) return found;

  return {
    day: targetDay,
    earliestClass: '08:30 AM',
    latestClass: '04:30 PM',
  };
}

function shiftTime12h(time12: string, deltaMinutes: number): string {
  const match = time12.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return time12;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  const total = (hours * 60 + minutes + deltaMinutes + 24 * 60) % (24 * 60);
  const nextH24 = Math.floor(total / 60);
  const nextM = total % 60;
  const nextPeriod = nextH24 >= 12 ? 'PM' : 'AM';
  const nextH12 = nextH24 % 12 === 0 ? 12 : nextH24 % 12;
  return `${String(nextH12).padStart(2, '0')}:${String(nextM).padStart(2, '0')} ${nextPeriod}`;
}

function buildDefaultRsvpBundle(user: User): UserRsvpBundle {
  const tomorrow = getTomorrowSchedule(user);
  const morningSlot = shiftTime12h(tomorrow.earliestClass, -50);
  const morningPredicted = shiftTime12h(morningSlot, 5);
  const returnSlot = shiftTime12h(tomorrow.latestClass, 15);
  const returnPredicted = shiftTime12h(returnSlot, 5);

  return {
    toCampus: {
      status: 'unconfirmed',
      bookingType: 'synced',
      assignedSlot: morningSlot,
      predictedBoardingTime: morningPredicted,
      seatStatus: 'priority',
      aiReason: 'Based on 12% predicted no-show rate & 5-min delay',
      boardingStatus: 'reserved',
    },
    returnHome: {
      status: 'unconfirmed',
      bookingType: 'synced',
      assignedSlot: returnSlot,
      predictedBoardingTime: returnPredicted,
      seatStatus: 'priority',
      aiReason: 'Balanced across 18% drop-off & 5-min evening delay',
      boardingStatus: 'reserved',
    },
  };
}

function saveRsvpState(userId: string, bundle: UserRsvpBundle): void {
  localStorage.setItem(`${RSVP_STORAGE_PREFIX}${userId}`, JSON.stringify(bundle));
}

export function getRsvpState(user: User): UserRsvpBundle {
  const fallback = buildDefaultRsvpBundle(user);
  try {
    const raw = localStorage.getItem(`${RSVP_STORAGE_PREFIX}${user.id}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<UserRsvpBundle>;
    if (!parsed.toCampus || !parsed.returnHome) return fallback;
    return {
      toCampus: { ...fallback.toCampus, ...parsed.toCampus },
      returnHome: { ...fallback.returnHome, ...parsed.returnHome },
    };
  } catch {
    return fallback;
  }
}

export async function confirmRsvp(
  user: User,
  direction: RideDirection
): Promise<UserRsvpBundle> {
  if (USE_MOCK) {
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    const current = getRsvpState(user);
    const defaults = buildDefaultRsvpBundle(user);
    const updated: UserRsvpBundle = {
      ...current,
      [direction]: {
        ...defaults[direction],
        status: 'confirmed',
        bookingType: 'synced',
        seatStatus: 'priority',
        boardingStatus: 'reserved',
      },
    };
    saveRsvpState(user.id, updated);
    const checkIn = getCheckInState(user.id);
    if (checkIn.studentStatus !== 'reserved') {
      saveCheckInState(user.id, { ...checkIn, studentStatus: 'reserved' });
    }
    return updated;
  }

  const response = await fetch('/api/rsvp/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, direction }),
  });
  if (!response.ok) throw new Error('Failed to confirm RSVP.');
  return (await response.json()) as UserRsvpBundle;
}

export async function skipRsvp(
  user: User,
  direction: RideDirection
): Promise<UserRsvpBundle> {
  if (USE_MOCK) {
    const current = getRsvpState(user);
    const updated: UserRsvpBundle = {
      ...current,
      [direction]: {
        ...current[direction],
        status: 'skipped',
        boardingStatus: 'reserved',
      },
    };
    saveRsvpState(user.id, updated);
    return updated;
  }

  const response = await fetch('/api/rsvp/skip', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, direction }),
  });
  if (!response.ok) throw new Error('Failed to skip RSVP.');
  return (await response.json()) as UserRsvpBundle;
}

export async function releaseSeat(
  user: User,
  direction: RideDirection
): Promise<UserRsvpBundle> {
  if (USE_MOCK) {
    const current = getRsvpState(user);
    const defaults = buildDefaultRsvpBundle(user);
    const updated: UserRsvpBundle = {
      ...current,
      [direction]: {
        ...defaults[direction],
        status: 'released',
        bookingType: 'synced',
        seatStatus: 'priority',
        boardingStatus: 'reserved',
      },
    };
    saveRsvpState(user.id, updated);

    const checkIn = getCheckInState(user.id);
    saveCheckInState(user.id, { ...checkIn, studentStatus: 'reserved' });
    return updated;
  }

  const response = await fetch('/api/pass/release', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, direction }),
  });
  if (!response.ok) throw new Error('Failed to release seat.');
  return (await response.json()) as UserRsvpBundle;
}

export async function bookCustomOrReschedulePass(
  user: User,
  direction: RideDirection,
  newTime12h: string
): Promise<UserRsvpBundle> {
  if (USE_MOCK) {
    const current = getRsvpState(user);
    const updated: UserRsvpBundle = {
      ...current,
      [direction]: {
        ...current[direction],
        status: 'confirmed',
        bookingType: 'custom',
        assignedSlot: newTime12h,
        predictedBoardingTime: shiftTime12h(newTime12h, 5),
        seatStatus: 'priority',
        boardingStatus: 'reserved',
        aiReason: 'Custom slot · Based on 12% no-show rate & 5-min delay',
      },
    };
    saveRsvpState(user.id, updated);

    const checkIn = getCheckInState(user.id);
    saveCheckInState(user.id, { ...checkIn, studentStatus: 'reserved' });
    return updated;
  }

  const response = await fetch('/api/pass/reschedule', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId: user.id, direction, newTime: newTime12h }),
  });
  if (!response.ok) throw new Error('Failed to update shuttle pass.');
  return (await response.json()) as UserRsvpBundle;
}

export function toggleSeatFullDemo(
  user: User,
  direction: RideDirection
): UserRsvpBundle {
  const current = getRsvpState(user);
  const nextSeatStatus: SeatAllocationStatus =
    current[direction].seatStatus === 'priority' ? 'full_standby' : 'priority';
  const updated: UserRsvpBundle = {
    ...current,
    [direction]: {
      ...current[direction],
      seatStatus: nextSeatStatus,
    },
  };
  saveRsvpState(user.id, updated);
  return updated;
}

// --- Carpool Alternatives ---

function getDefaultCarpoolMatches(): CarpoolMatch[] {
  return [
    {
      id: 'CP-1',
      driverName: 'Daniel Tan',
      verified: true,
      departureTime: '07:45 AM',
      seatsLeft: 2,
      fuelSplit: 'RM 2.50',
      requested: false,
    },
    {
      id: 'CP-2',
      driverName: 'Siti Nurhaliza',
      verified: true,
      departureTime: '07:50 AM',
      seatsLeft: 1,
      fuelSplit: 'RM 3.00',
      requested: false,
    },
  ];
}

export function getCarpoolMatches(userId: string): CarpoolMatch[] {
  try {
    const raw = localStorage.getItem(`${CARPOOL_STORAGE_PREFIX}${userId}`);
    if (!raw) return getDefaultCarpoolMatches();
    const parsed = JSON.parse(raw) as CarpoolMatch[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return getDefaultCarpoolMatches();
    }
    return parsed;
  } catch {
    return getDefaultCarpoolMatches();
  }
}

export async function requestCarpoolMatch(
  userId: string,
  matchId: string
): Promise<CarpoolMatch[]> {
  if (USE_MOCK) {
    const current = getCarpoolMatches(userId);
    const updated = current.map((match) =>
      match.id === matchId ? { ...match, requested: true } : match
    );
    localStorage.setItem(
      `${CARPOOL_STORAGE_PREFIX}${userId}`,
      JSON.stringify(updated)
    );
    return updated;
  }

  const response = await fetch('/api/carpool/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, matchId }),
  });
  if (!response.ok) throw new Error('Failed to request carpool.');
  return (await response.json()) as CarpoolMatch[];
}

// --- Check-In Boarding Simulator & Reliability Score ---

function getDefaultCheckInState(): CheckInSimState {
  return {
    shuttleCode: 'Shuttle #04',
    seatsFilled: 38,
    seatsTotal: 40,
    standbyReleased: 2,
    studentStatus: 'reserved',
  };
}

export function getCheckInState(userId: string): CheckInSimState {
  try {
    const raw = localStorage.getItem(`${CHECKIN_STORAGE_PREFIX}${userId}`);
    if (!raw) return getDefaultCheckInState();
    const parsed = JSON.parse(raw) as Partial<CheckInSimState>;
    return { ...getDefaultCheckInState(), ...parsed };
  } catch {
    return getDefaultCheckInState();
  }
}

function saveCheckInState(userId: string, state: CheckInSimState): void {
  localStorage.setItem(
    `${CHECKIN_STORAGE_PREFIX}${userId}`,
    JSON.stringify(state)
  );
}

function persistUser(user: User): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

export async function simulateCardTap(
  user: User,
  direction: RideDirection
): Promise<{
  checkIn: CheckInSimState;
  updatedUser: User;
  updatedRsvp: UserRsvpBundle;
}> {
  const current = getCheckInState(user.id);
  const currentRsvp = getRsvpState(user);
  const alreadyBoarded = currentRsvp[direction].boardingStatus === 'boarded';

  const nextCheckIn: CheckInSimState = {
    ...current,
    seatsFilled: alreadyBoarded
      ? current.seatsFilled
      : Math.min(current.seatsTotal, current.seatsFilled + 1),
    studentStatus: 'boarded',
  };

  const baseScore = user.reliabilityScore ?? 95;
  const nextScore = alreadyBoarded ? baseScore : Math.min(100, baseScore + 1);
  const updatedUser: User = {
    ...user,
    reliabilityScore: nextScore,
  };

  const updatedRsvp: UserRsvpBundle = {
    ...currentRsvp,
    [direction]: {
      ...currentRsvp[direction],
      boardingStatus: 'boarded',
    },
  };

  saveCheckInState(user.id, nextCheckIn);
  saveRsvpState(user.id, updatedRsvp);
  persistUser(updatedUser);

  return { checkIn: nextCheckIn, updatedUser, updatedRsvp };
}

export async function simulateNoShow(
  user: User,
  direction: RideDirection
): Promise<{
  checkIn: CheckInSimState;
  updatedUser: User;
  updatedRsvp: UserRsvpBundle;
}> {
  const current = getCheckInState(user.id);
  const currentRsvp = getRsvpState(user);
  const wasBoarded = currentRsvp[direction].boardingStatus === 'boarded';

  const nextCheckIn: CheckInSimState = {
    ...current,
    seatsFilled: wasBoarded
      ? Math.max(0, current.seatsFilled - 1)
      : current.seatsFilled,
    studentStatus: 'no_show',
  };

  const baseScore = user.reliabilityScore ?? 95;
  const nextScore = Math.max(0, baseScore - 10);
  const updatedUser: User = {
    ...user,
    reliabilityScore: nextScore,
  };

  const updatedRsvp: UserRsvpBundle = {
    ...currentRsvp,
    [direction]: {
      ...currentRsvp[direction],
      boardingStatus: 'no_show',
    },
  };

  saveCheckInState(user.id, nextCheckIn);
  saveRsvpState(user.id, updatedRsvp);
  persistUser(updatedUser);

  return { checkIn: nextCheckIn, updatedUser, updatedRsvp };
}

export function resetCheckInDemo(
  user: User,
  direction: RideDirection
): {
  checkIn: CheckInSimState;
  updatedUser: User;
  updatedRsvp: UserRsvpBundle;
} {
  const defaultCheckIn = getDefaultCheckInState();
  const allUsers = getAllUsersMap();
  const baseMockScore = allUsers[user.id]?.reliabilityScore ?? 98;
  const updatedUser: User = {
    ...user,
    reliabilityScore: baseMockScore,
  };

  const currentRsvp = getRsvpState(user);
  const updatedRsvp: UserRsvpBundle = {
    ...currentRsvp,
    [direction]: {
      ...currentRsvp[direction],
      boardingStatus: 'reserved',
    },
  };

  saveCheckInState(user.id, defaultCheckIn);
  saveRsvpState(user.id, updatedRsvp);
  persistUser(updatedUser);

  return { checkIn: defaultCheckIn, updatedUser, updatedRsvp };
}

// --- Auth & Custom Ride ---

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as User;
    if (!parsed || typeof parsed.id !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }
    const allUsers = getAllUsersMap();
    if (USE_MOCK && allUsers[parsed.id]) {
      return {
        ...allUsers[parsed.id],
        reliabilityScore:
          typeof parsed.reliabilityScore === 'number'
            ? parsed.reliabilityScore
            : allUsers[parsed.id].reliabilityScore,
      };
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
    const allUsers = getAllUsersMap();
    const user = allUsers[normalizedId];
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
