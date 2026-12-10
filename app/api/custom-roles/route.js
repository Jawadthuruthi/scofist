import { NextResponse } from 'next/server';
import connectToDB from '@/lib/db';
import CustomRole from '@/models/CustomRole';
import apiResponse from '@/lib/apiResponse';
import { escapeRegExp, isStandardRoleName } from '@/lib/roles';
import { requireCollegeAdminOrApiKey } from '@/lib/roleMembership';

export async function GET(req) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const url = new URL(req.url);
        const requestedLimit = parseInt(url.searchParams.get('limit') || '100', 10);
        const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
            ? Math.min(requestedLimit, 100)
            : 100;

        const roles = await CustomRole.find().sort({ createdAt: -1 }).limit(limit).lean();
        return NextResponse.json({ success: true, roles }, { status: 200 });
    } catch (error) {
        return apiResponse.error(error);
    }
}

export async function POST(req) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const { name, description } = await req.json();

        if (!name?.trim()) {
            return NextResponse.json({ message: 'Role name is required' }, { status: 400 });
        }

        const trimmedName = name.trim();
        if (isStandardRoleName(trimmedName)) {
            return NextResponse.json(
                { message: 'A standard role with this name already exists' },
                { status: 409 }
            );
        }

        const existing = await CustomRole.findOne({
            name: { $regex: new RegExp(`^${escapeRegExp(trimmedName)}$`, 'i') },
        }).lean();
        if (existing) {
            return NextResponse.json(
                { message: 'A role with this name already exists' },
                { status: 409 }
            );
        }

        const role = await CustomRole.create({
            name: trimmedName,
            description: description?.trim() || '',
            isSystemRole: false,
            members: [],
        });

        return NextResponse.json(
            { success: true, role, message: 'Role created successfully!' },
            { status: 201 }
        );
    } catch (error) {
        return apiResponse.error(error);
    }
}
