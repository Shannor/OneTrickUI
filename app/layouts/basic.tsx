import { Link, Outlet } from 'react-router';
import { Logo } from '~/components/logo';
import { ModeToggle } from '~/components/mode-toggle';
import { TooltipProvider } from '~/components/ui/tooltip';

export function Basic() {
  return (
    <div className="flex min-h-screen flex-col">
      <TooltipProvider>
        <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
          <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between px-6">
            <div className="flex items-center gap-4">
              <Link to="/" className="flex items-center gap-2">
                <Logo className="h-8 w-auto" />
                <span className="font-heading text-2xl font-normal uppercase tracking-wider">
                  <span className="text-primary">1</span> Trick
                </span>
              </Link>
            </div>
            <div className="flex items-center gap-2">
              <ModeToggle />
            </div>
          </div>
        </header>
        <main className="flex-1">
          <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-[1440px] flex-1 flex-col items-center justify-start p-6 2xl:p-6">
            <Outlet />
          </div>
        </main>
      </TooltipProvider>
    </div>
  );
}

export default Basic;
