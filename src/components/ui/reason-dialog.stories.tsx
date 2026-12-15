import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { Button } from './button';
import { ReasonDialog } from './reason-dialog';

const meta = { title: 'UI/ReasonDialog', component: ReasonDialog } satisfies Meta<
  typeof ReasonDialog
>;

export default meta;
type Story = StoryObj<typeof meta>;

function Demo({ fail }: { fail?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="destructive" onClick={() => setOpen(true)}>
        Disable company
      </Button>
      <ReasonDialog
        open={open}
        onOpenChange={setOpen}
        title="Disable this company?"
        description="Its members lose access. Say why."
        confirmLabel="Disable"
        onConfirm={async () => {
          await new Promise((resolve) => setTimeout(resolve, 600));
          if (fail) throw new Error('Rejected');
        }}
      />
    </>
  );
}

const noop = () => undefined;
const base = {
  open: false,
  onOpenChange: noop,
  title: '',
  confirmLabel: '',
  onConfirm: () => Promise.resolve(),
};

export const Default: Story = { args: base, render: () => <Demo /> };

export const Failing: Story = { args: base, render: () => <Demo fail /> };
