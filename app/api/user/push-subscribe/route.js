import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { parseUser } from "@/lib/utils";
import User from "@/models/User";
import connectToDB from "@/lib/db";

export async function GET() {
  try {
    const headerStore = await headers();
    const user = parseUser(headerStore);

    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const publicKey = (
      process.env.VAPID_PUBLIC_KEY ||
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
      ""
    ).trim();

    if (!publicKey) {
      return NextResponse.json(
        { error: "Push notifications are not configured on the server." },
        { status: 500 }
      );
    }

    return NextResponse.json({ publicKey });
  } catch (error) {
    console.error("Error fetching VAPID public key:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req) {
  try {
    await connectToDB();
    const headerStore = await headers();
    const user = parseUser(headerStore);

    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const subscription = await req.json();

    if (
      !subscription ||
      !subscription.endpoint ||
      !subscription.keys?.p256dh ||
      !subscription.keys?.auth
    ) {
      return NextResponse.json(
        { error: "Invalid subscription object" },
        { status: 400 }
      );
    }

    // Find the user and upsert the subscription by endpoint so rotated keys are updated
    const existingUser = await User.findById(user._id)
      .select("pushSubscriptions")
      .lean();
    if (!existingUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const currentSubs = (existingUser.pushSubscriptions || []).filter(
      (s) => s?.endpoint && s.endpoint !== subscription.endpoint
    );
    currentSubs.push(subscription);

    await User.findByIdAndUpdate(user._id, {
      $set: { pushSubscriptions: currentSubs.slice(-10) },
    });

    return NextResponse.json({ success: true, message: "Subscription saved" });
  } catch (error) {
    console.error("Error saving push subscription:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(req) {
  try {
    await connectToDB();
    const headerStore = await headers();
    const user = parseUser(headerStore);

    if (!user || !user._id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let endpoint = null;
    try {
      const body = await req.json();
      endpoint = body?.endpoint;
    } catch (e) {
      // Body may be empty if deleting all subscriptions
    }

    if (endpoint) {
      await User.findByIdAndUpdate(user._id, {
        $pull: { pushSubscriptions: { endpoint } },
      });
    } else {
      await User.findByIdAndUpdate(user._id, {
        pushSubscriptions: [],
      });
    }

    return NextResponse.json({ success: true, message: "Subscription removed" });
  } catch (error) {
    console.error("Error removing push subscription:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
