export interface AppUserSummary {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: string;
}

export const users: AppUserSummary[] = [];

export const rootUser: AppUserSummary = {
  id: "guest",
  name: "MediStock Operator",
  email: "Not signed in",
  avatar: "",
  role: "guest",
};
