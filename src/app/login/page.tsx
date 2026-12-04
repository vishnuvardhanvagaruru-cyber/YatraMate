import { Suspense } from "react";
import { LoginView } from "@/components/LoginView";

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50 text-sm font-medium text-stone-600">
          Loading sign-in...
        </div>
      }
    >
      <LoginView />
    </Suspense>
  );
}
