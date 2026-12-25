import { TokenUser } from "../types/user.types";

export type ServiceResponse = {
  status: number;
  message?: string;
  data?: any;
  cookieData?: {
    user: TokenUser;
    refreshToken: string;
  };
};
