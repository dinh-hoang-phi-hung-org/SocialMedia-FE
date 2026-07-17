export type LiveKitTokenRequest = {
  roomName: string;
  displayName?: string;
};

export type LiveKitTokenResponse = {
  token: string;
  url: string;
  roomName: string;
};
