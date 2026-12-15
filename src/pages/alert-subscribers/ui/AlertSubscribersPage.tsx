import SettingsShell from "@/app/components/SettingsShell";
import { useAuthGuard } from "@/app/hooks/useAuthGuard";
import { AlertSubscribersScreen } from "@/src/features/alert-subscribers";

export default function AlertSubscribersPage() {
  const isReady = useAuthGuard();

  if (!isReady) return null;

  return (
    <SettingsShell activePath="/alert-subscribers">
      <AlertSubscribersScreen />
    </SettingsShell>
  );
}
