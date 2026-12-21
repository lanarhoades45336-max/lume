import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  Divider,
  EmptyState,
  Field,
  FormError,
  IconButton,
  Input,
  LinkButton,
  Menu,
  Notice,
  ProgressBar,
  RadioGroup,
  Select,
  Skeleton,
  Spinner,
  Stack,
  Switch,
  Tabs,
  Textarea,
  Toast,
  Tooltip,
  VisuallyHidden,
} from "../index";

const meta = {
  title: "Lume UI/Primitives",
  parameters: { layout: "centered" },
  tags: ["autodocs"],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function SwitchDemo() {
  const [on, setOn] = useState(true);
  return <Switch checked={on} label="Autoplay" onChange={setOn} />;
}

function RadioDemo() {
  const [value, setValue] = useState("original");
  return (
    <RadioGroup
      label="Aspect"
      value={value}
      options={[
        { value: "original", label: "Original" },
        { value: "square", label: "Square" },
      ]}
      onChange={setValue}
    />
  );
}

function DialogDemo() {
  const [open, setOpen] = useState(true);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Open dialog</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Delete post">
        <p>This removes the post from every feed.</p>
      </Dialog>
    </>
  );
}

export const Buttons: Story = {
  render: () => (
    <Stack direction="row" gap="3" wrap>
      <Button>Publish</Button>
      <Button variant="secondary">Preview</Button>
      <Button variant="ghost">Cancel</Button>
      <Button variant="danger">Delete</Button>
      <Button loading>Saving</Button>
      <Button error="Try again">Retry</Button>
    </Stack>
  ),
};

export const IconButtons: Story = {
  render: () => (
    <Stack direction="row" gap="3">
      <IconButton label="Close">×</IconButton>
      <IconButton label="Like" variant="solid">
        ♥
      </IconButton>
    </Stack>
  ),
};

export const LinkButtons: Story = {
  render: () => <LinkButton href="#compose">Share a moment</LinkButton>,
};

export const Inputs: Story = {
  render: () => (
    <Stack gap="4">
      <Input label="Email" type="email" placeholder="you@example.com" />
      <Input label="Handle" hint="Lowercase letters, numbers, underscore." defaultValue="luz" />
      <Input label="Password" type="password" error="Use at least 12 characters." />
    </Stack>
  ),
};

export const Textareas: Story = {
  render: () => <Textarea label="Caption" placeholder="Tell the story behind this frame." />,
};

export const Selects: Story = {
  render: () => (
    <Select
      label="Visibility"
      options={[
        { value: "public", label: "Public" },
        { value: "private", label: "Only me" },
      ]}
    />
  ),
};

export const Checkboxes: Story = {
  render: () => <Checkbox label="Allow comments" defaultChecked />,
};

export const Switches: Story = { render: () => <SwitchDemo /> };

export const RadioGroups: Story = { render: () => <RadioDemo /> };

export const Fields: Story = {
  render: () => (
    <Field label="Display name" hint="Shown on your profile.">
      {({ id, describedBy }) => (
        <input id={id} className="lui-input" aria-describedby={describedBy} defaultValue="Luz" />
      )}
    </Field>
  ),
};

export const FormErrors: Story = {
  render: () => <FormError>That handle is already taken.</FormError>,
};

export const Avatars: Story = {
  render: () => (
    <Stack direction="row" gap="3" align="center">
      <Avatar name="Ada Lumen" size="sm" status="online" />
      <Avatar name="Luz Ferreira" />
      <Avatar name="Kai Mori" size="lg" />
    </Stack>
  ),
};

export const Badges: Story = {
  render: () => (
    <Stack direction="row" gap="2">
      <Badge>Draft</Badge>
      <Badge tone="accent">New</Badge>
      <Badge tone="success">Ready</Badge>
      <Badge tone="danger">Failed</Badge>
    </Stack>
  ),
};

export const Cards: Story = {
  render: () => (
    <Card>
      <strong>Golden hour</strong>
      <p>A card is the default surface for grouped content.</p>
    </Card>
  ),
};

export const Notices: Story = {
  render: () => (
    <Stack gap="3">
      <Notice tone="accent" title="Heads up">
        Your clip is still processing.
      </Notice>
      <Notice tone="danger" title="Upload failed">
        The file could not be read.
      </Notice>
    </Stack>
  ),
};

export const Skeletons: Story = {
  render: () => (
    <Stack gap="2">
      <Skeleton width={220} height={14} />
      <Skeleton width={160} height={14} />
      <Skeleton width={72} height={72} radius="full" />
    </Stack>
  ),
};

export const Spinners: Story = {
  render: () => (
    <Stack direction="row" gap="4" align="center">
      <Spinner size="sm" />
      <Spinner />
      <Spinner size="lg" />
    </Stack>
  ),
};

export const ProgressBars: Story = {
  render: () => (
    <Stack gap="4">
      <ProgressBar value={64} label="Upload" />
      <ProgressBar indeterminate label="Transcoding" />
    </Stack>
  ),
};

export const TabsStory: Story = {
  render: () => (
    <Tabs
      tabs={[
        { id: "posts", label: "Posts", content: "Your published frames." },
        { id: "likes", label: "Likes", content: "Frames you saved." },
      ]}
    />
  ),
};

export const Dialogs: Story = { render: () => <DialogDemo /> };

export const Tooltips: Story = {
  render: () => (
    <Tooltip label="Plays only while in view">
      <Button variant="ghost">Autoplay</Button>
    </Tooltip>
  ),
};

export const Menus: Story = {
  render: () => (
    <Menu
      label="More"
      items={[
        { label: "Copy link" },
        { label: "Report", danger: true },
        { label: "Delete", danger: true, disabled: true },
      ]}
    />
  ),
};

export const Toasts: Story = {
  render: () => <Toast tone="success">Profile saved.</Toast>,
};

export const EmptyStates: Story = {
  render: () => <EmptyState title="Nothing here yet" description="Be the first to post a frame." />,
};

export const Dividers: Story = {
  render: () => (
    <div style={{ width: 280 }}>
      <Divider label="or" />
    </div>
  ),
};

export const Stacks: Story = {
  render: () => (
    <Stack direction="row" gap="4" align="center" justify="between">
      <Badge>Row</Badge>
      <Badge tone="accent">Stack</Badge>
    </Stack>
  ),
};

export const VisuallyHiddens: Story = {
  render: () => (
    <Button>
      Like <VisuallyHidden>post by Ada</VisuallyHidden>
    </Button>
  ),
};
