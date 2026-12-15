import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Account, SignOut } from '@/components/ui/icons';
import { useAuth } from '@/core/auth';

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

export interface UserMenuProps {
  /** Where Sign out lands (replacing the page): the login page of the portal the menu is in. */
  signOutTo: string;
  /** The account page of the portal the menu is in. */
  accountPath: string;
}

/** Signed-in user's menu in the header: who is signed in, their account, and Sign out (spec §5.5). */
export function UserMenu({ signOutTo, accountPath }: UserMenuProps) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="gap-2 px-2"
          aria-label={t('userMenu.open', { name: user.name })}
        >
          <Avatar className="size-7">
            <AvatarFallback className="text-foreground">{initialsOf(user.name)}</AvatarFallback>
          </Avatar>
          <span className="hidden text-sm sm:inline">{user.name}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="grid">
          <span className="truncate">{user.name}</span>
          <span className="truncate text-xs font-normal text-muted-foreground">{user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to={accountPath}>
            <Account aria-hidden="true" />
            {t('userMenu.account')}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={() => {
            void logout().then(() => navigate(signOutTo, { replace: true }));
          }}
        >
          <SignOut aria-hidden="true" />
          {t('auth.signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
