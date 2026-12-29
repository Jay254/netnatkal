import { Egg } from "lucide-react";
import { PageHeader } from "@/components/page/Page";
import { useAuth } from "@/context/AuthContext";

const Home = () => {
  const { user } = useAuth();
  return (
    <div className="p-4 md:p-8 space-y-5">
      <PageHeader icon={Egg} title={`Karibu, ${user?.name.split(" ")[0]}`} subtitle="You're signed in. Farm records haven't been added yet." />
    </div>
  );
};

export default Home;
