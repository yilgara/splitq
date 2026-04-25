import HomeDashboard from "../components/HomeDashboard";
import AuthGate from "../components/auth/AuthGate";

export default function Page() {
  return (
    <AuthGate>
      <HomeDashboard />
    </AuthGate>
  );
}
