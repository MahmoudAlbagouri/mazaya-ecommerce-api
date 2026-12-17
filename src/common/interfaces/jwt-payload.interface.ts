/** Claims of both tokens: which admin, on which signed-in device. */
export interface JwtPayload {
  sub: string;
  /** Id of the session row; deleting the row signs that device out. */
  sid: string;
}

/** Shape of `request.user` after a token strategy ran. */
export type AuthUser = JwtPayload;
