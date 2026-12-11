import { createSlice } from '@reduxjs/toolkit';

const readStoredUser = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem('userInfo') || 'null');
    return parsed?.token && parsed?.user ? parsed : null;
  } catch {
    return null;
  }
};

const initialState = {
  userInfo: readStoredUser(),
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials(state, action) {
      const next = {
        token: action.payload.token,
        refresh_token: action.payload.refresh_token,
        user: action.payload.user,
      };
      if (!next.token || !next.user) return;
      state.userInfo = next;
      localStorage.setItem('userInfo', JSON.stringify(next));
    },
    updateTokens(state, action) {
      if (!state.userInfo) return;
      state.userInfo = {
        ...state.userInfo,
        token: action.payload.token,
        refresh_token: action.payload.refresh_token || state.userInfo.refresh_token,
        user: action.payload.user || state.userInfo.user,
      };
      localStorage.setItem('userInfo', JSON.stringify(state.userInfo));
    },
    logout(state) {
      state.userInfo = null;
      localStorage.removeItem('userInfo');
    },
  },
});

export const { setCredentials, updateTokens, logout } = authSlice.actions;

export default authSlice.reducer;
