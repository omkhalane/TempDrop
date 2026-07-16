import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Transfer {
  code: string;
  filename: string;
  size: number;
  uploadedAt: number;
}

interface AppState {
  apiUrl: string;
  recentTransfers: Transfer[];
  addTransfer: (transfer: Transfer) => void;
  roomTokens: Record<string, string>; // roomCode -> user session token
  adminTokens: Record<string, string>; // roomCode -> admin token
  addRoomToken: (roomCode: string, token: string) => void;
  addAdminToken: (roomCode: string, token: string) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      apiUrl: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8787',
      recentTransfers: [],
      addTransfer: (transfer) => set((state) => ({ 
        recentTransfers: [transfer, ...state.recentTransfers.filter(t => t.code !== transfer.code)].slice(0, 10) 
      })),
      roomTokens: {},
      adminTokens: {},
      addRoomToken: (roomCode, token) => set((state) => ({
        roomTokens: { ...state.roomTokens, [roomCode]: token }
      })),
      addAdminToken: (roomCode, token) => set((state) => ({
        adminTokens: { ...state.adminTokens, [roomCode]: token }
      })),
    }),
    {
      name: 'tempdrop-storage',
    }
  )
);
