import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

let user; const refreshMe = vi.fn(); const logout = vi.fn();
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user, refreshMe, logout }) }));
vi.mock('@/api/homieshub', () => ({ default: { patch: vi.fn(), post: vi.fn() } }));
import api from '@/api/homieshub';
import PickUsernameGate from './PickUsernameGate';

const show = (path = '/') => render(<MemoryRouter initialEntries={[path]}><PickUsernameGate /></MemoryRouter>);
beforeEach(() => { vi.clearAllMocks(); user = { username: 'homie123', displayName: 'homie123', mustPickUsername: true }; });
afterEach(cleanup);

describe('PickUsernameGate', () => {
  it('stays away for named accounts, guests and /join', () => {
    show('/join'); expect(screen.queryByRole('dialog')).toBeNull(); cleanup();
    user = { username: 'nate', mustPickUsername: false }; show(); expect(screen.queryByRole('dialog')).toBeNull(); cleanup();
    user = null; show(); expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('saves the picked name', async () => {
    api.patch.mockResolvedValue({}); show();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: '@Nate_1' } });
    fireEvent.click(screen.getByText('Continue'));
    await waitFor(() => expect(refreshMe).toHaveBeenCalled());
    expect(api.patch).toHaveBeenCalledWith('/profile/me', { username: 'nate_1', name: 'nate_1' });
  });
  it('says when a name is taken', async () => {
    api.patch.mockRejectedValue({ response: { status: 409 } }); show();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'nate' } });
    fireEvent.click(screen.getByText('Continue'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(refreshMe).not.toHaveBeenCalled();
  });
});
