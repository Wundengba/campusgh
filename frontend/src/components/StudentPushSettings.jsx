import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient.js";
import { urlBase64ToUint8Array } from "../utils/webPush.js";

const isPushSupported = () =>
  typeof window !== "undefined"
  && "serviceWorker" in navigator
  && "PushManager" in window
  && "Notification" in window;

const errorText = (error) => error?.message || "The push notification request failed.";

export default function StudentPushSettings() {
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [permission, setPermission] = useState("default");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    if (!isPushSupported()) return undefined;
    let active = true;
    setSupported(true);
    setPermission(Notification.permission);

    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => {
        if (active) setEnabled(Boolean(subscription));
      })
      .catch((error) => {
        if (active) setErrorMessage(`Push status could not be checked: ${errorText(error)}`);
      });

    return () => {
      active = false;
    };
  }, []);

  const enablePush = async () => {
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    let subscription;
    let createdSubscription = false;
    try {
      if (!supabase) throw new Error("Push notifications need an active Campus Ghana connection.");
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      setPermission(permission);
      if (permission !== "granted") {
        throw new Error(permission === "denied"
          ? "Notifications are blocked in your browser settings."
          : "Browser notification permission was not granted.");
      }

      const registration = await navigator.serviceWorker.ready;
      subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        const { data, error } = await supabase.functions.invoke("student-push", {
          body: { action: "public-key" },
        });
        if (error) throw error;
        if (!data?.publicKey) throw new Error("The push service did not provide its public key.");
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(data.publicKey),
        });
        createdSubscription = true;
      }

      const { error } = await supabase.functions.invoke("student-push", {
        body: { action: "subscribe", subscription: subscription.toJSON() },
      });
      if (error) throw error;
      setEnabled(true);
      setStatusMessage("Browser push notifications are enabled on this device.");
    } catch (error) {
      if (createdSubscription && subscription) {
        try {
          await subscription.unsubscribe();
        } catch (cleanupError) {
          console.error("Could not remove the unregistered browser push subscription:", cleanupError);
        }
      }
      setErrorMessage(`Push notifications could not be enabled: ${errorText(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const disablePush = async () => {
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      if (!supabase) throw new Error("Push notifications need an active Campus Ghana connection.");
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const { error } = await supabase.functions.invoke("student-push", {
          body: { action: "unsubscribe", endpoint: subscription.endpoint },
        });
        if (error) throw error;
        const unsubscribed = await subscription.unsubscribe();
        if (!unsubscribed) {
          setEnabled(Boolean(await registration.pushManager.getSubscription()));
          throw new Error("The server subscription was removed, but this browser did not unsubscribe.");
        }
      }
      setEnabled(false);
      setStatusMessage("Browser push notifications are off on this device.");
    } catch (error) {
      setErrorMessage(`Push notifications could not be turned off: ${errorText(error)}`);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      if (!supabase) throw new Error("Push notifications need an active Campus Ghana connection.");
      const { data, error } = await supabase.functions.invoke("student-push", {
        body: { action: "test" },
      });
      if (error) throw error;
      if (!data?.sent) {
        throw new Error(data?.failed
          ? "No device received the test. Check browser permission and try again."
          : "No active browser subscriptions were found for this account.");
      }
      setStatusMessage(data.failed
        ? `Test push sent to ${data.sent} device${data.sent === 1 ? "" : "s"}; ${data.failed} could not be reached.`
        : "Test push sent. Check this device and any other subscribed devices.");
    } catch (error) {
      setErrorMessage(`Test push could not be sent: ${errorText(error)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="student-push-settings" aria-labelledby="student-push-settings-title">
      <div>
        <span>OPTIONAL ALERTS</span>
        <h2 id="student-push-settings-title">Browser push notifications</h2>
        <p>
          Get student updates, Campus Social activity, and new study-team or direct messages.
          Notifications may appear on your lock screen; you can turn them off here or in browser settings.
        </p>
      </div>
      {!supported ? (
        <p className="student-push-settings-message">
          This browser does not support web push. Try an up-to-date browser on a secure connection.
        </p>
      ) : (
        <div className="student-push-settings-actions">
          {permission === "denied" && (
            <p className="student-push-settings-message">
              Notifications are blocked for this site. Allow them in your browser’s site settings, then reload this page.
            </p>
          )}
          {enabled ? (
            <>
              <button type="button" className="btn btn-outline" onClick={() => void sendTest()} disabled={busy}>
                {busy ? "Working..." : "Send test"}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => void disablePush()} disabled={busy}>
                Turn off on this device
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-blue" onClick={() => void enablePush()} disabled={busy}>
              {busy ? "Enabling..." : "Enable browser notifications"}
            </button>
          )}
        </div>
      )}
      {errorMessage && <p className="student-push-settings-error" role="alert">{errorMessage}</p>}
      {statusMessage && <p className="student-push-settings-message" role="status">{statusMessage}</p>}
    </section>
  );
}
