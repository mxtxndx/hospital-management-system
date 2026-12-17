import { useColorMode } from "@chakra-ui/react";
import { FiMoon, FiSun } from "react-icons/fi";

export function WardlineLogo() {
  const { colorMode } = useColorMode();
  const variant = colorMode === "dark" ? "reverse" : "color";
  return (
    <img
      className="wordmark"
      width="248"
      height="64"
      alt="Wardline"
      src={`/brand/wardline-lockup-${variant}.svg`}
    />
  );
}

export function ThemeToggle() {
  const { colorMode, toggleColorMode } = useColorMode();
  const dark = colorMode === "dark";
  const label = dark ? "Use light theme" : "Use dark theme";
  return (
    <button
      type="button"
      className="theme-toggle"
      title={label}
      aria-label={label}
      onClick={toggleColorMode}
    >
      {dark ? <FiSun /> : <FiMoon />}
    </button>
  );
}
