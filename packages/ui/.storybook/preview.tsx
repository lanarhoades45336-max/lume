import type { Preview } from "@storybook/react-vite";
import "@lume/design-tokens/css";
import "../src/styles.css";

const preview: Preview = {
  parameters: {
    layout: "centered",
    backgrounds: {
      default: "dark",
      values: [
        { name: "dark", value: "#0e0c0b" },
        { name: "light", value: "#fbf7f2" },
      ],
    },
  },
  decorators: [
    (Story) => (
      <div data-theme="dark" style={{ padding: 24, minWidth: 320 }}>
        <Story />
      </div>
    ),
  ],
};

export default preview;
