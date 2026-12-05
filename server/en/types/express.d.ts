declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        nom: string;
        prenom: string;
        space: "fr" | "en";
      };
      tokenPayload?: {
        userId: string;
        role: string;
        space: "fr" | "en";
        tokenType: "access" | "refresh";
        sessionId?: string;
        deviceId?: string;
      };
    }
  }
}

export {};
