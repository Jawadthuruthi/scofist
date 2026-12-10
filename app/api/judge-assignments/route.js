import { NextResponse } from "next/server";
import connectToDB from "@/lib/db";
import JudgeAssignment from "@/models/JudgeAssignment";
import Program from "@/models/Program";
import Division from "@/models/Division";
import User from "@/models/User";
import CustomRole from "@/models/CustomRole";

// GET - List judge assignments
export async function GET(request) {
  try {
    await connectToDB();
    const { searchParams } = new URL(request.url);
    const programId = searchParams.get("programId");
    const divisionId = searchParams.get("divisionId");
    const judgeId = searchParams.get("judgeId");
    const year = searchParams.get("year");

    const query = {};
    if (programId) query.programId = programId;
    if (divisionId) query.divisionId = divisionId;
    if (judgeId) query.judgeId = judgeId;
    if (year) query.year = year;

    const rawAssignments = await JudgeAssignment.find(query)
      .sort({ createdAt: -1 })
      .populate("programId", "name rules topics criteria")
      .populate("divisionId", "name")
      .lean();

    const judgeIds = [
      ...new Set(rawAssignments.map((a) => a.judgeId).filter(Boolean)),
    ];
    const judgeUsers =
      judgeIds.length > 0
        ? await User.find({ _id: { $in: judgeIds } }).select("_id name").lean()
        : [];
    const judgeNameMap = new Map(
      judgeUsers.map((u) => [String(u._id), u.name])
    );

    const assignments = rawAssignments.map((doc) => {
      if (doc.programId && typeof doc.programId === "object") {
        doc.programName = doc.programId.name || doc.programName;
      }
      if (doc.divisionId && typeof doc.divisionId === "object") {
        doc.divisionName = doc.divisionId.name || doc.divisionName;
        doc.divisionId = doc.divisionId._id;
      }
      if (doc.judgeId) {
        doc.userName =
          judgeNameMap.get(String(doc.judgeId)) || doc.judgeName || doc.judgeId;
      }
      return doc;
    });

    return NextResponse.json({ success: true, assignments });
  } catch (error) {
    console.error("Error fetching judge assignments:", error);
    return NextResponse.json(
      { success: false, message: "Failed to fetch judge assignments" },
      { status: 500 }
    );
  }
}

// POST - Create a new judge assignment
export async function POST(request) {
  try {
    await connectToDB();
    const body = await request.json();
    const { judgeId, programId, divisionId, judgeNumber, year, createdBy, judgeName } = body;

    if (!judgeId || !programId || !judgeNumber || !year) {
      return NextResponse.json(
        {
          success: false,
          message: "judgeId, programId, judgeNumber, and year are required",
        },
        { status: 400 }
      );
    }

    // Check if this judgeNumber is already taken for this program/year
    const conflicting = await JudgeAssignment.findOne({
      programId,
      judgeNumber,
      year,
    });

    if (conflicting) {
      return NextResponse.json(
        {
          success: false,
          message: `Judge ${judgeNumber} is already assigned to this program.`,
        },
        { status: 409 }
      );
    }

    // Check if this judge (User) is already assigned to another program and it's still pending
    const pendingAssignment = await JudgeAssignment.findOne({
      judgeId,
      year,
      isCompleted: false,
    }).populate("programId", "name");

    if (pendingAssignment) {
      const pendingProgramName = pendingAssignment.programName || pendingAssignment.programId?.name || "another program";
      return NextResponse.json(
        {
          success: false,
          message: `This judge is already assigned to "${pendingProgramName}" and it is still pending. Mark it as completed before assigning them to a new program.`,
        },
        { status: 409 }
      );
    }

    // Fetch program (divisionId is a plain String in the Program model)
    const program = await Program.findById(programId).select("name divisionId");

    if (!program) {
      return NextResponse.json(
        { success: false, message: "Program not found" },
        { status: 404 }
      );
    }

    // Resolve division name using the string divisionId
    const resolvedDivisionId = divisionId || program.divisionId;
    let divisionName = "";
    if (resolvedDivisionId) {
      const division = await Division.findById(resolvedDivisionId).select("name");
      divisionName = division?.name || "";
    }

    // Find the actual User account or external Judge role member for this judgeId
    const normalizedJudgeId = String(judgeId).trim();
    const judgeEmailLower = normalizedJudgeId.toLowerCase();
    let resolvedJudgeId = normalizedJudgeId;
    let defaultJudgeName = "";

    const judgeUser = await User.findById(normalizedJudgeId).select("_id name").lean()
      || (normalizedJudgeId.includes("@")
        ? await User.findOne({ email: judgeEmailLower }).select("_id name").lean()
        : null);

    if (judgeUser) {
      resolvedJudgeId = judgeUser._id.toString();
      defaultJudgeName = judgeUser.name;
    } else if (normalizedJudgeId.includes("@")) {
      const customJudgeRole = await CustomRole.findOne({
        name: "Judge",
        "members.email": judgeEmailLower,
      })
        .select("members")
        .lean();
      const member = customJudgeRole?.members?.find(
        (m) => m.email === judgeEmailLower
      );
      if (member) {
        resolvedJudgeId = judgeEmailLower;
        defaultJudgeName =
          member.name?.trim() || judgeEmailLower.split("@")[0].toUpperCase();
      }
    }

    if (!judgeUser && !defaultJudgeName) {
      return NextResponse.json(
        {
          success: false,
          message: `No Judge user account found with this ID.`,
        },
        { status: 404 }
      );
    }

    const assignment = await JudgeAssignment.create({
      judgeId: resolvedJudgeId,
      judgeName: judgeName || defaultJudgeName,
      programId,
      programName: program.name,
      divisionId: resolvedDivisionId || "",
      divisionName,
      judgeNumber,
      year,
      createdBy,
      isCompleted: false,
    });

    return NextResponse.json({ success: true, assignment }, { status: 201 });
  } catch (error) {
    console.error("Error creating judge assignment:", error);
    if (error.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message: "A judge with this number is already assigned to this program.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, message: "Failed to create judge assignment" },
      { status: 500 }
    );
  }
}

// DELETE - Remove a judge assignment
export async function DELETE(request) {
  try {
    await connectToDB();
    const body = await request.json();
    const { assignmentId } = body;

    if (!assignmentId) {
      return NextResponse.json(
        { success: false, message: "Assignment ID is required" },
        { status: 400 }
      );
    }

    await JudgeAssignment.findByIdAndDelete(assignmentId);

    return NextResponse.json({
      success: true,
      message: "Judge assignment removed",
    });
  } catch (error) {
    console.error("Error deleting judge assignment:", error);
    return NextResponse.json(
      { success: false, message: "Failed to delete judge assignment" },
      { status: 500 }
    );
  }
}

// PATCH - Update a judge assignment (edit judge, or send/dismiss alert)
export async function PATCH(request) {
  try {
    await connectToDB();
    const body = await request.json();
    const { assignmentId, judgeId, judgeName, judgeNumber, alertMessage, alertActive, isReady } = body;

    if (!assignmentId) {
      return NextResponse.json(
        { success: false, message: "Assignment ID is required" },
        { status: 400 }
      );
    }

    const updateFields = {};
    if (judgeId !== undefined) updateFields.judgeId = judgeId;
    if (judgeName !== undefined) updateFields.judgeName = judgeName;
    if (judgeNumber !== undefined) updateFields.judgeNumber = judgeNumber;
    if (alertMessage !== undefined) updateFields.alertMessage = alertMessage;
    if (alertActive !== undefined) updateFields.alertActive = alertActive;
    if (isReady !== undefined) updateFields.isReady = isReady;

    const assignment = await JudgeAssignment.findByIdAndUpdate(
      assignmentId,
      { $set: updateFields },
      { new: true }
    );

    if (!assignment) {
      return NextResponse.json(
        { success: false, message: "Assignment not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Judge assignment updated",
      assignment,
    });
  } catch (error) {
    console.error("Error updating judge assignment:", error);
    if (error.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          message: "A judge with this number is already assigned to this program.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { success: false, message: "Failed to update judge assignment" },
      { status: 500 }
    );
  }
}
