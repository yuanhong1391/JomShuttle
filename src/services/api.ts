export const USE_MOCK = false;

const STORAGE_KEY = 'jomshuttle_user';
const RSVP_STORAGE_PREFIX = 'jomshuttle_rsvp_';
const CARPOOL_STORAGE_PREFIX = 'jomshuttle_carpool_';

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
export type SeatAllocationStatus = 'priority' | 'standard' | 'full_standby';
export type BoardingStatus = 'reserved' | 'boarded' | 'no_show';

export interface DirectionRsvpState {
  status: RsvpStatus;
  bookingType: BookingType;
  assignedSlot: string;
  predictedBoardingTime: string;
  seatStatus: SeatAllocationStatus;
  aiReason: string;
  boardingStatus: BoardingStatus;
  promotedFromStandby?: boolean;
}

export interface UserRsvpBundle {
  toCampus: DirectionRsvpState;
  returnHome: DirectionRsvpState;
}

export interface CarpoolMember {
  id: string;
  name: string;
  isHost: boolean;
  paid: boolean;
}

export interface CarpoolSplit {
  id: number;
  hostId: string;
  hostName: string;
  hostScore: number;
  verified: boolean;
  route: string;
  pickupPoint: string;
  totalFare: number;
  minPax: number;
  maxPax: number;
  currentPax: number;
  memberIds: string[];
  members: CarpoolMember[];
  paidCount: number;
  coRiderCount: number;
  departed: boolean;
  currentPerPax: number;
  nextJoinPerPax: number;
  fullPerPax: number;
  status: 'ready' | 'waiting' | 'departed';
  leavingInMins: number;
  estimatedTimeSavedMins: number;
}

export async function fetchCarpoolSplits(rain = false): Promise<CarpoolSplit[]> {
  return apiRequest<CarpoolSplit[]>(
    `/api/carpool/splits?rain=${rain ? 'true' : 'false'}`
  );
}

export async function createCarpoolSplit(params: {
  userId: string;
  totalFare: number;
  minPax: number;
  leavingInMins: number;
  pickupPoint: string;
  rain?: boolean;
}): Promise<{ split: CarpoolSplit; autoReleasedSlot: string | null }> {
  return apiRequest<{ split: CarpoolSplit; autoReleasedSlot: string | null }>(
    '/api/carpool/splits',
    jsonRequest({ ...params, rain: params.rain ?? false })
  );
}

export async function joinCarpoolSplit(
  splitId: number,
  userId: string,
  rain = false
): Promise<{ split: CarpoolSplit; autoReleasedSlot: string | null }> {
  return apiRequest<{ split: CarpoolSplit; autoReleasedSlot: string | null }>(
    `/api/carpool/splits/${splitId}/join`,
    jsonRequest({ userId, rain })
  );
}

export async function leaveCarpoolSplit(
  splitId: number,
  userId: string,
  rain = false
): Promise<{ deleted?: boolean; splitId?: number; split: CarpoolSplit | null }> {
  return apiRequest<{
    deleted?: boolean;
    splitId?: number;
    split: CarpoolSplit | null;
  }>(
    `/api/carpool/splits/${splitId}/leave`,
    jsonRequest({ userId, rain })
  );
}

export async function departCarpoolSplit(
  splitId: number,
  userId: string,
  rain = false
): Promise<{ split: CarpoolSplit }> {
  return apiRequest<{ split: CarpoolSplit }>(
    `/api/carpool/splits/${splitId}/depart`,
    jsonRequest({ userId, rain })
  );
}

export async function toggleCarpoolPaid(
  splitId: number,
  userId: string,
  targetUserId: string,
  rain = false
): Promise<{ split: CarpoolSplit }> {
  return apiRequest<{ split: CarpoolSplit }>(
    `/api/carpool/splits/${splitId}/toggle-paid`,
    jsonRequest({ userId, targetUserId, rain })
  );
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

export interface AdminFleetItem {
  name: string;
  slot: string;
  direction: RideDirection;
  occupied: number;
  capacity: number;
  status: 'Full' | 'Boarding' | 'Scheduled';
}

export interface AdminAiMetrics {
  delayMaeReduction: number;
  noShowMaeReduction: number;
  delayBaselineMae: number;
  delayAiMae: number;
  noShowBaselineMae: number;
  noShowAiMae: number;
  weather: 'clear' | 'rain';
  peakNoShowPct: number;
  standbyBufferSeats: number;
}

export interface AdminDashboard {
  kpis: {
    seatUtilizationRate: number;
    predictedNoShowRate: number;
    peakShortfall: number;
    totalSeats: number;
    bookings: number;
  };
  aiRecommendation: string;
  aiMetrics?: AdminAiMetrics;
  fleetList: AdminFleetItem[];
  dispatched: boolean;
}

const WEEKDAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

async function apiRequest<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(path, init);
  const body: unknown = await response.json();

  if (!response.ok) {
    const detail =
      typeof body === 'object' &&
      body !== null &&
      'detail' in body &&
      typeof body.detail === 'string'
        ? body.detail
        : 'The request could not be completed.';
    throw new Error(detail);
  }

  return body as T;
}

function jsonRequest(body: unknown, method = 'POST'): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function persistUser(user: User): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
}

function saveRsvpState(userId: string, bundle: UserRsvpBundle): void {
  localStorage.setItem(`${RSVP_STORAGE_PREFIX}${userId}`, JSON.stringify(bundle));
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
  const nextHour = Math.floor(total / 60);
  const nextMinute = total % 60;
  const nextPeriod = nextHour >= 12 ? 'PM' : 'AM';
  const displayHour = nextHour % 12 === 0 ? 12 : nextHour % 12;
  return `${String(displayHour).padStart(2, '0')}:${String(nextMinute).padStart(2, '0')} ${nextPeriod}`;
}

function buildDefaultRsvpBundle(user: User): UserRsvpBundle {
  const tomorrow = getTomorrowSchedule(user);
  const morningSlot = shiftTime12h(tomorrow.earliestClass, -50);
  const returnSlot = shiftTime12h(tomorrow.latestClass, 15);

  return {
    toCampus: {
      status: 'unconfirmed',
      bookingType: 'synced',
      assignedSlot: morningSlot,
      predictedBoardingTime: shiftTime12h(morningSlot, 5),
      seatStatus: 'priority',
      aiReason: 'Based on predicted no-show rate & 5-min delay',
      boardingStatus: 'reserved',
    },
    returnHome: {
      status: 'unconfirmed',
      bookingType: 'synced',
      assignedSlot: returnSlot,
      predictedBoardingTime: shiftTime12h(returnSlot, 5),
      seatStatus: 'priority',
      aiReason: 'Balanced across predicted drop-off & 5-min evening delay',
      boardingStatus: 'reserved',
    },
  };
}

function toUser(
  user: Omit<User, 'portalSyncStatus' | 'schedule'> & {
    portalStatus: PortalSyncStatus;
  },
  schedule: DailySchedule[] = []
): User {
  return {
    id: user.id,
    name: user.name,
    role: user.role,
    reliabilityScore: user.reliabilityScore,
    portalSyncStatus: user.portalStatus,
    schedule,
  };
}

async function fetchSchedule(studentId: string): Promise<DailySchedule[]> {
  const schedule = await apiRequest<
    Record<DayOfWeek, { earliest: string | null; latest: string | null }>
  >(`/api/schedule/${encodeURIComponent(studentId)}`);

  return WEEKDAYS.flatMap((day) => {
    const item = schedule[day];
    if (!item?.earliest || !item.latest) return [];
    return [
      {
        day,
        earliestClass: item.earliest,
        latestClass: item.latest,
      },
    ];
  });
}

export function getTomorrowSchedule(user: User): DailySchedule {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const jsDay = tomorrow.getDay();
  const targetDay: DayOfWeek =
    jsDay >= 1 && jsDay <= 5 ? WEEKDAYS[jsDay - 1] : 'Mon';

  return (
    user.schedule?.find((schedule) => schedule.day === targetDay) ?? {
      day: targetDay,
      earliestClass: '08:30 AM',
      latestClass: '04:30 PM',
    }
  );
}

export function getRsvpState(user: User): UserRsvpBundle {
  const fallback = buildDefaultRsvpBundle(user);
  const raw = localStorage.getItem(`${RSVP_STORAGE_PREFIX}${user.id}`);
  if (!raw) return fallback;

  try {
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

export async function fetchRsvpState(
  userId: string,
  rain = false
): Promise<UserRsvpBundle> {
  const bundle = await apiRequest<UserRsvpBundle>(
    `/api/pass/${encodeURIComponent(userId)}?rain=${rain ? 'true' : 'false'}`
  );
  saveRsvpState(userId, bundle);
  return bundle;
}

export async function getAllStudents(): Promise<User[]> {
  const users = await apiRequest<
    Array<Omit<User, 'portalSyncStatus' | 'schedule'> & { portalStatus: PortalSyncStatus }>
  >('/api/admin/students');
  return users.map((user) => toUser(user));
}

export async function getAdminDashboard(rain = false): Promise<AdminDashboard> {
  return apiRequest<AdminDashboard>(
    `/api/admin/dashboard?rain=${rain ? 'true' : 'false'}`
  );
}

export async function approveExtraShuttleDispatch(): Promise<boolean> {
  await apiRequest<{ dispatched: boolean }>(
    '/api/admin/dispatch',
    jsonRequest({})
  );
  return true;
}

export async function fastForwardDeparture(
  slot = '07:20 AM',
  direction: RideDirection = 'toCampus'
): Promise<{ departedSlot: string; nextSlot: string; promotedCount: number }> {
  return apiRequest<{
    departedSlot: string;
    nextSlot: string;
    promotedCount: number;
  }>('/api/demo/fast-forward-departure', jsonRequest({ slot, direction }));
}

export async function registerStudent(input: {
  id: string;
  name: string;
}): Promise<User> {
  const id = input.id.trim().toUpperCase();
  const name = input.name.trim();
  if (!id) throw new Error('Student ID is required.');
  if (!name) throw new Error('Full Name is required.');

  const response = await apiRequest<{
    newStudent: Omit<User, 'portalSyncStatus' | 'schedule'> & {
      portalStatus: PortalSyncStatus;
    };
  }>('/api/admin/students', jsonRequest({ id, name }));

  return toUser(response.newStudent);
}

export async function confirmRsvp(
  user: User,
  direction: RideDirection,
  rain = false
): Promise<UserRsvpBundle> {
  await apiRequest(
    '/api/rsvp/confirm',
    jsonRequest({ userId: user.id, direction, rain })
  );
  return fetchRsvpState(user.id, rain);
}

export async function skipRsvp(
  user: User,
  direction: RideDirection
): Promise<UserRsvpBundle> {
  await apiRequest(
    '/api/rsvp/skip',
    jsonRequest({ userId: user.id, direction })
  );
  return fetchRsvpState(user.id);
}

export async function releaseSeat(
  user: User,
  direction: RideDirection
): Promise<UserRsvpBundle> {
  await apiRequest(
    '/api/pass/release',
    jsonRequest({ userId: user.id, direction })
  );
  return fetchRsvpState(user.id);
}

export interface ShuttleSlotOption {
  slotTime: string;
  booked: number;
  capacity: number;
  seatsLeft: number;
  isFull: boolean;
}

export async function fetchShuttleSlots(
  direction: RideDirection
): Promise<ShuttleSlotOption[]> {
  return apiRequest<ShuttleSlotOption[]>(
    `/api/shuttle/slots?direction=${encodeURIComponent(direction)}`
  );
}

export async function bookCustomOrReschedulePass(
  user: User,
  direction: RideDirection,
  newTime12h: string,
  rain = false
): Promise<UserRsvpBundle> {
  await apiRequest(
    '/api/pass/custom',
    jsonRequest({ userId: user.id, direction, newTime: newTime12h, rain })
  );
  return fetchRsvpState(user.id, rain);
}

const DEFAULT_CARPOOL_MATCHES: CarpoolMatch[] = [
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

export function getCarpoolMatches(userId: string): CarpoolMatch[] {
  const raw = localStorage.getItem(`${CARPOOL_STORAGE_PREFIX}${userId}`);
  if (!raw) return DEFAULT_CARPOOL_MATCHES;
  try {
    const matches = JSON.parse(raw) as CarpoolMatch[];
    return Array.isArray(matches) && matches.length > 0
      ? matches
      : DEFAULT_CARPOOL_MATCHES;
  } catch {
    return DEFAULT_CARPOOL_MATCHES;
  }
}

export async function requestCarpoolMatch(
  userId: string,
  matchId: string
): Promise<CarpoolMatch[]> {
  const updated = getCarpoolMatches(userId).map((match) =>
    match.id === matchId ? { ...match, requested: true } : match
  );
  localStorage.setItem(
    `${CARPOOL_STORAGE_PREFIX}${userId}`,
    JSON.stringify(updated)
  );
  return updated;
}

export async function getCheckInState(
  userId: string,
  direction: RideDirection,
  slot: string
): Promise<CheckInSimState> {
  const live = await apiRequest<{
    shuttleName: string;
    occupied: number;
    capacity: number;
    standbyReleased: number;
    boardingStatus: BoardingStatus;
  }>(
    `/api/shuttle/live/${encodeURIComponent(slot)}?studentId=${encodeURIComponent(userId)}&direction=${direction}`
  );
  return {
    shuttleCode: live.shuttleName,
    seatsFilled: live.occupied,
    seatsTotal: live.capacity,
    standbyReleased: live.standbyReleased,
    studentStatus: live.boardingStatus,
  };
}

interface CheckInResult {
  checkIn: CheckInSimState;
  updatedUser: User;
  updatedRsvp: UserRsvpBundle;
  warningMsg?: string;
}

export async function simulateCardTap(
  user: User,
  direction: RideDirection
): Promise<CheckInResult> {
  const pass = getRsvpState(user)[direction];
  const result = await apiRequest<{ reliabilityScore: number }>(
    '/api/checkin/tap',
    jsonRequest({ userId: user.id, direction })
  );
  const updatedUser = { ...user, reliabilityScore: result.reliabilityScore };
  persistUser(updatedUser);
  const [checkIn, updatedRsvp] = await Promise.all([
    getCheckInState(user.id, direction, pass.assignedSlot),
    fetchRsvpState(user.id),
  ]);
  return { checkIn, updatedUser, updatedRsvp };
}

export async function simulateNoShow(
  user: User,
  direction: RideDirection
): Promise<CheckInResult> {
  const pass = getRsvpState(user)[direction];
  const result = await apiRequest<{ reliabilityScore: number; warningMsg: string }>(
    '/api/checkin/noshow',
    jsonRequest({ userId: user.id, direction })
  );
  const updatedUser = { ...user, reliabilityScore: result.reliabilityScore };
  persistUser(updatedUser);
  const [checkIn, updatedRsvp] = await Promise.all([
    getCheckInState(user.id, direction, pass.assignedSlot),
    fetchRsvpState(user.id),
  ]);
  return { checkIn, updatedUser, updatedRsvp, warningMsg: result.warningMsg };
}

export async function resetCheckInDemo(
  user: User,
  direction: RideDirection
): Promise<CheckInResult> {
  const pass = getRsvpState(user)[direction];
  const result = await apiRequest<{ reliabilityScore: number }>(
    '/api/checkin/reset',
    jsonRequest({ userId: user.id, direction })
  );
  const updatedUser = { ...user, reliabilityScore: result.reliabilityScore };
  persistUser(updatedUser);
  const [checkIn, updatedRsvp] = await Promise.all([
    getCheckInState(user.id, direction, pass.assignedSlot),
    fetchRsvpState(user.id),
  ]);
  return { checkIn, updatedUser, updatedRsvp };
}

export function getStoredUser(): User | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as User;
    return parsed && typeof parsed.id === 'string' && typeof parsed.role === 'string'
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export async function loginUser(id: string, password = ''): Promise<User> {
  const normalizedId = id.trim().toUpperCase();
  if (!normalizedId) {
    throw new Error('Please enter your Student or Admin ID.');
  }

  const response = await apiRequest<
    Omit<User, 'portalSyncStatus' | 'schedule'> & {
      portalStatus: PortalSyncStatus;
    }
  >(
    '/api/auth/login',
    jsonRequest({ id: normalizedId, password })
  );
  let user = toUser(response);

  if (user.role === 'student') {
    const [schedule, rsvp] = await Promise.all([
      fetchSchedule(user.id),
      fetchRsvpState(user.id),
    ]);
    user = {
      ...user,
      schedule,
      portalSyncStatus: schedule.length > 0 ? 'synced' : 'pending',
    };
    saveRsvpState(user.id, rsvp);
  }

  persistUser(user);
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
  return apiRequest<CustomRideRequest>(
    '/api/rides/custom',
    jsonRequest(params)
  );
}
