// Demo mode: redirect immediately to admin dashboard
import { redirect } from "next/navigation";

export default function AuthPage() {
  redirect("/admin");
  
  // This line won't be reached, but TypeScript needs a return
  return null;
}
