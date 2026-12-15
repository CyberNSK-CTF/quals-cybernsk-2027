export interface Credentials {
  username: string;
  password: string;
}

export interface TotpEnrollment {
  secret: string;
  uri: string;
}
