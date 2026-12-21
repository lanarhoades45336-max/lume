"use client";

import { useEffect, useState } from "react";

export function WelcomeToast() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let value: string | null = null;
    try {
      value = sessionStorage.getItem("lume:welcome");
      if (value) sessionStorage.removeItem("lume:welcome");
    } catch {
      return;
    }
    if (!value) return;
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div className="toast" data-welcome-toast role="status">
      Welcome to Lume. The feed is yours.
    </div>
  );
}
