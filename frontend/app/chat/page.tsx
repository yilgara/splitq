import AmbientChat from "../../components/AmbientChat";
import AuthGate from "../../components/auth/AuthGate";

export default function Page() {
  return (
    <AuthGate>
      <AmbientChat />
    </AuthGate>
  );
}
