import { Link } from "@tanstack/react-router";
import { Menu } from "lucide-react";
import { useEffect, useState } from "react";

import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { navLinks } from "@/content/site";
import { supabase } from "@/integrations/supabase/client";

export function Header() {
  const [open, setOpen] = useState(false);
  const [portalLink, setPortalLink] = useState<"/auth" | "/portal" | "/admin">("/auth");
  const signedIn = portalLink !== "/auth";

  useEffect(() => {
    const resolvePortal = async () => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return setPortalLink("/auth");
      const { data: isAdmin } = await supabase.rpc("has_role", {
        _user_id: userId,
        _role: "admin",
      });
      setPortalLink(isAdmin ? "/admin" : "/portal");
    };
    void resolvePortal();
    const { data } = supabase.auth.onAuthStateChange(() => void resolvePortal());
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <header className="section-dark sticky top-0 z-50 w-full border-b border-border">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        <Logo variant="onDark" />

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {navLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="nav-underline rounded-md px-3 py-2 text-sm font-medium text-slate transition-colors hover:text-headline"
              activeProps={{ className: "text-headline" }}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button
            asChild
            variant="outline"
            className="hidden border-border bg-secondary text-headline hover:bg-accent hover:text-headline sm:inline-flex"
          >
            <Link to={portalLink}>{signedIn ? "My portal" : "Client login"}</Link>
          </Button>
          <Button asChild className="cta-emerald hidden shadow-cta sm:inline-flex">
            <Link to="/get-started">Get Started</Link>
          </Button>

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="border-border bg-secondary text-headline hover:bg-accent hover:text-headline lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[86vw] max-w-sm">
              <SheetTitle className="px-1 text-base">Menu</SheetTitle>
              <nav aria-label="Mobile" className="mt-4 flex flex-col gap-1">
                {navLinks.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setOpen(false)}
                    className="rounded-md px-3 py-3 text-base font-medium text-headline transition-colors hover:bg-accent"
                  >
                    {link.label}
                  </Link>
                ))}
                <Button asChild variant="outline" className="mt-4 w-full">
                  <Link to={portalLink} onClick={() => setOpen(false)}>
                    {signedIn ? "My portal" : "Client login"}
                  </Link>
                </Button>
                <Button asChild className="mt-2 w-full">
                  <Link to="/get-started" onClick={() => setOpen(false)}>
                    Get Started
                  </Link>
                </Button>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
