"use client";

import { useState, useEffect } from "react";
import { Bell, BellOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

// Function to convert VAPID key to Uint8Array
const urlBase64ToUint8Array = (base64String) => {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");

  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
};

const applicationServerKeysMatch = (subscription, expectedKeyBytes) => {
  const rawKey = subscription?.options?.applicationServerKey;
  if (!rawKey) return true;
  const actual = new Uint8Array(rawKey);
  if (actual.length !== expectedKeyBytes.length) return false;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] !== expectedKeyBytes[i]) return false;
  }
  return true;
};

const resolveVapidPublicKey = async () => {
  const buildKey = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "").trim();
  if (buildKey) return buildKey;
  try {
    const res = await fetch("/api/user/push-subscribe", {
      credentials: "include",
    });
    if (!res.ok) return "";
    const data = await res.json().catch(() => ({}));
    return (data?.publicKey || "").trim();
  } catch (err) {
    console.warn("Could not fetch VAPID public key from server:", err);
    return "";
  }
};

const syncSubscriptionWithServer = async (subscription) => {
  const res = await fetch("/api/user/push-subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(subscription),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `Subscription sync failed (${res.status})`);
  }
};

const waitForActiveRegistration = async (registerIfMissing = false) => {
  let registration = await navigator.serviceWorker.getRegistration();
  if (!registration && registerIfMissing) {
    registration = await navigator.serviceWorker.register("/sw.js", {
      updateViaCache: "none",
    });
  } else if (!registration && process.env.NODE_ENV !== "development") {
    // Parent Providers registers /sw.js in its own effect right after mount; wait briefly for ready.
    let timerId;
    try {
      registration = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => {
          timerId = setTimeout(() => resolve(null), 4000);
        }),
      ]);
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }

  if (!registration) return null;
  if (registration.active) return registration;

  const worker = registration.installing || registration.waiting;
  if (worker) {
    await new Promise((resolve) => {
      const timerId = setTimeout(resolve, 5000);
      const onStateChange = () => {
        if (worker.state === "activated" || worker.state === "redundant") {
          clearTimeout(timerId);
          worker.removeEventListener("statechange", onStateChange);
          resolve();
        }
      };
      worker.addEventListener("statechange", onStateChange);
    });
  }

  const refreshed = await navigator.serviceWorker.getRegistration();
  return refreshed?.active ? refreshed : null;
};

export default function PushNotificationToggle({ iconOnly = false, className }) {
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    let isCancelled = false;

    // Intercept and swallow non-Error unhandled rejections (e.g. browser Event objects from disconnects)
    const handleUnhandledRejection = (event) => {
      if (
        event &&
        (event.reason instanceof Event ||
          (event.reason && typeof event.reason === "object" && (event.reason.type || event.reason.isTrusted)))
      ) {
        event.preventDefault?.();
      }
    };

    const handleError = (event) => {
      if (
        event &&
        (event instanceof Event ||
          event.error instanceof Event ||
          (event.error && typeof event.error === "object" && (event.error.type || event.error.isTrusted)) ||
          !event.message ||
          event.message === "Script error." ||
          !(event.error instanceof Error))
      ) {
        event.preventDefault?.();
      }
    };

    window.addEventListener("unhandledrejection", handleUnhandledRejection);
    window.addEventListener("error", handleError);

    const supported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setIsSupported(supported);

    const syncExistingSubscription = async () => {
      let isOptedOut = false;
      try {
        isOptedOut = localStorage.getItem("notifications_enabled") === "false";
      } catch (storageErr) {
        console.warn("Could not read notification preference:", storageErr);
      }

      if (
        !supported ||
        isOptedOut ||
        typeof Notification === "undefined" ||
        Notification.permission !== "granted"
      ) {
        if (!isCancelled) setIsSubscribed(false);
        return;
      }

      try {
        const registration = await waitForActiveRegistration(false);
        if (!registration?.pushManager) {
          if (!isCancelled) setIsSubscribed(false);
          return;
        }

        const vapidPublicKey = await resolveVapidPublicKey();
        const convertedVapidKey = vapidPublicKey
          ? urlBase64ToUint8Array(vapidPublicKey)
          : null;

        let subscription = await registration.pushManager.getSubscription();
        if (
          subscription &&
          convertedVapidKey &&
          !applicationServerKeysMatch(subscription, convertedVapidKey)
        ) {
          await subscription.unsubscribe();
          subscription = null;
        }
        if (!subscription && convertedVapidKey) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: convertedVapidKey,
          });
        }

        if (!subscription) {
          if (!isCancelled) setIsSubscribed(false);
          return;
        }

        await syncSubscriptionWithServer(subscription);
        if (!isCancelled) setIsSubscribed(true);
      } catch (error) {
        console.warn("Could not verify/sync push subscription:", error);
        if (!isCancelled) setIsSubscribed(false);
      }
    };

    syncExistingSubscription();

    return () => {
      isCancelled = true;
      window.removeEventListener("unhandledrejection", handleUnhandledRejection);
      window.removeEventListener("error", handleError);
    };
  }, []);

  const unsubscribe = async () => {
    setIsLoading(true);
    try {
      try {
        localStorage.setItem("notifications_enabled", "false");
      } catch (storageErr) {
        console.warn("Could not save notification preference:", storageErr);
      }
      setIsSubscribed(false);

      if (isSupported) {
        try {
          const registration = await navigator.serviceWorker.getRegistration();
          const subscription = await registration?.pushManager?.getSubscription();
          if (subscription) {
            try {
              await fetch("/api/user/push-subscribe", {
                method: "DELETE",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ endpoint: subscription.endpoint }),
              });
            } catch (e) {
              console.warn("Failed to delete subscription on server:", e);
            }
            await subscription.unsubscribe();
          }
        } catch (e) {
          console.warn("Error unsubscribing worker:", e);
        }
      }
      toast.info("Notifications disabled");
    } catch (error) {
      console.error("Error unsubscribing:", error);
      toast.error("Failed to disable notifications");
    } finally {
      setIsLoading(false);
    }
  };

  const subscribe = async () => {
    setIsLoading(true);
    try {
      if (!isSupported) {
        setIsSubscribed(false);
        if (typeof window !== "undefined" && !window.isSecureContext) {
          toast.error("Push alerts require an HTTPS connection.");
        } else {
          toast.error("Push notifications are not supported on this browser.");
        }
        return;
      }

      // Request notification permission immediately inside click handler for mobile browsers (iOS/Android)
      if (typeof Notification !== "undefined") {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          toast.error("Notification permission denied. Enable in site settings.");
          setIsSubscribed(false);
          try {
            localStorage.setItem("notifications_enabled", "false");
          } catch (storageErr) {
            console.warn("Could not save notification preference:", storageErr);
          }
          return;
        }
      }

      const vapidPublicKey = await resolveVapidPublicKey();
      if (!vapidPublicKey) {
        setIsSubscribed(false);
        toast.error("Push notifications are not configured on the server.");
        return;
      }

      const registration = await waitForActiveRegistration(true);
      if (!registration?.active) {
        throw new Error("Service worker is still activating. Please try again.");
      }

      const convertedVapidKey = urlBase64ToUint8Array(vapidPublicKey);
      let subscription = await registration.pushManager.getSubscription();
      if (subscription && !applicationServerKeysMatch(subscription, convertedVapidKey)) {
        await subscription.unsubscribe();
        subscription = null;
      }
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: convertedVapidKey,
        });
      }

      await syncSubscriptionWithServer(subscription);

      try {
        localStorage.setItem("notifications_enabled", "true");
      } catch (storageErr) {
        console.warn("Could not save notification preference:", storageErr);
      }

      setIsSubscribed(true);
      toast.success("Notifications enabled!");
    } catch (error) {
      console.error("Error subscribing to push notifications:", error);
      setIsSubscribed(false);
      toast.error(error?.message || "Failed to enable push notifications.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggle = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (isLoading) return;
    if (isSubscribed) {
      unsubscribe().catch((err) => console.warn(err));
    } else {
      subscribe().catch((err) => console.warn(err));
    }
  };

  if (iconOnly) {
    return (
      <Button
        variant="ghost"
        size="icon"
        className={cn("shrink-0", className)}
        onClick={handleToggle}
        disabled={isLoading}
        title={
          isSubscribed
            ? "Notifications Enabled (Click to disable)"
            : isLoading
            ? "Updating..."
            : "Notifications Disabled (Click to enable)"
        }
        aria-label={isSubscribed ? "Notifications Enabled" : "Notifications Disabled"}
      >
        {isLoading ? (
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
        ) : isSubscribed ? (
          <Bell className="w-5 h-5 text-emerald-600 dark:text-emerald-400 fill-emerald-600/15" />
        ) : (
          <BellOff className="w-5 h-5 text-muted-foreground" />
        )}
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "w-full justify-start text-muted-foreground hover:bg-accent hover:text-accent-foreground shrink-0",
        className
      )}
      onClick={handleToggle}
      disabled={isLoading}
    >
      {isLoading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-muted-foreground" />
          Updating...
        </>
      ) : isSubscribed ? (
        <>
          <Bell className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          Notifications Enabled
        </>
      ) : (
        <>
          <BellOff className="mr-2 h-4 w-4 text-muted-foreground" />
          Notifications Disabled
        </>
      )}
    </Button>
  );
}
