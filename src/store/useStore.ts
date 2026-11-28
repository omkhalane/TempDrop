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
  removeRoomToken: (roomCode:string) => void;
  addAdminToken: (roomCode: string, token: string) => void;
}

export const useStore = create<AppState>()(
  persist(
    (set) => ({
      apiUrl: '',
      recentTransfers: [],
      addTransfer: (transfer) => set((state) => ({ 
        recentTransfers: [transfer, ...state.recentTransfers.filter(t => t.code !== transfer.code)].slice(0, 10) 
      })),
      roomTokens: {},
      adminTokens: {},
      addRoomToken: (roomCode, token) => set((state) => ({
        roomTokens: { ...state.roomTokens, [roomCode]: token }
      })),
      removeRoomToken: roomCode => set(state=>{const roomTokens={...state.roomTokens};delete roomTokens[roomCode];return {roomTokens};}),
      addAdminToken: (roomCode, token) => set((state) => ({
        adminTokens: { ...state.adminTokens, [roomCode]: token }
      })),
    }),
    {
      name: 'tempdrop-storage',
      partialize: (state) => ({ recentTransfers: state.recentTransfers, roomTokens: state.roomTokens, adminTokens: state.adminTokens }),
      merge: (persisted, current) => ({ ...current, ...(persisted as Partial<AppState>), apiUrl: '' }),
    }
  )
);
