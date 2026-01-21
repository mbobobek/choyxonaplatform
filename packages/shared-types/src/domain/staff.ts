export type StaffRole = 'owner' | 'cashier' | 'headwaiter' | 'waiter' | 'kitchen';

export type Staff = {
  staffId: string;
  role: StaffRole;
};
