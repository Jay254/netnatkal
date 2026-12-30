import type { Role } from "@shared/schemas";
import { useStaff } from "@/context/session";
import ManagerHome from "./ManagerHome";
import OwnerHome from "./OwnerHome";
import WorkerHome from "./WorkerHome";

const HOMES: Record<Role, () => React.ReactNode> = { owner: OwnerHome, manager: ManagerHome, worker: WorkerHome };

/** The first page after signing in. Each role has its own; the server refuses what a role may not see, whatever the page asks. */
export default function Dashboard() {
  const { user } = useStaff();
  if (!user) return null;
  const Home = HOMES[user.role];
  return <Home />;
}
