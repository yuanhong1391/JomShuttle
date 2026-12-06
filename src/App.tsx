import { useState } from 'react';
import { MobileShell } from './components/MobileShell';
import { StudentLayout } from './components/StudentLayout';
import { LoginPage } from './pages/LoginPage';
import { AdminPortal } from './pages/AdminPortal';
import { getStoredUser, logoutUser, type User } from './services/api';

export default function App() {
  const [user, setUser] = useState<User | null>(() => getStoredUser());
  const [isRainy, setIsRainy] = useState(false);

  function handleLogout() {
    logoutUser();
    setUser(null);
  }

  function handleToggleRain() {
    setIsRainy((prev) => !prev);
  }

  if (user?.role === 'admin') {
    return (
      <AdminPortal
        user={user}
        isRainy={isRainy}
        onToggleRain={handleToggleRain}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <MobileShell>
      {!user ? (
        <LoginPage onLoginSuccess={setUser} />
      ) : (
        <StudentLayout
          user={user}
          isRainy={isRainy}
          onToggleRain={handleToggleRain}
          onUserUpdate={setUser}
          onLogout={handleLogout}
        />
      )}
    </MobileShell>
  );
}
