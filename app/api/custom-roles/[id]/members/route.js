import { NextResponse } from 'next/server';
import connectToDB from '@/lib/db';
import CustomRole from '@/models/CustomRole';
import apiResponse from '@/lib/apiResponse';
import { normalizeEmail } from '@/lib/roles';
import {
    addMemberToCustomRoleDoc,
    requireCollegeAdminOrApiKey,
} from '@/lib/roleMembership';

// Add member by email
export async function POST(req, { params }) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const { id } = await params;
        const body = await req.json().catch(() => ({}));
        const { email, name } = body || {};

        const role = await CustomRole.findById(id);
        if (!role) {
            return NextResponse.json({ message: 'Role not found' }, { status: 404 });
        }

        const result = await addMemberToCustomRoleDoc(role, email, name);
        if (!result.ok) {
            return NextResponse.json(
                { message: result.message },
                { status: result.status }
            );
        }

        return NextResponse.json(
            { success: true, role: result.role, message: 'Member added successfully!' },
            { status: 200 }
        );
    } catch (error) {
        return apiResponse.error(error);
    }
}

// Remove member by email (?email=xxx@yyy.com)
export async function DELETE(req, { params }) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const { id } = await params;
        const url = new URL(req.url);
        const emailLower = normalizeEmail(url.searchParams.get('email') || '');

        if (!emailLower) {
            return NextResponse.json({ message: 'Email query param is required' }, { status: 400 });
        }

        const role = await CustomRole.findById(id);
        if (!role) {
            return NextResponse.json({ message: 'Role not found' }, { status: 404 });
        }

        const before = role.members.length;
        role.members = role.members.filter(
            (m) => normalizeEmail(m?.email) !== emailLower
        );

        if (role.members.length === before) {
            return NextResponse.json({ message: 'Member not found in this role' }, { status: 404 });
        }

        await role.save();
        return NextResponse.json(
            { success: true, message: 'Member removed successfully!' },
            { status: 200 }
        );
    } catch (error) {
        return apiResponse.error(error);
    }
}
