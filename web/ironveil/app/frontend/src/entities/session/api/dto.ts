export interface TokenResponseDTO {
  access_token: string;
  token_type: 'bearer';
}

export interface RegisterResponseDTO {
  message: string;
  totp_secret: string;
  totp_uri: string;
}
