import { NextResponse } from 'next/server';
import connectToDB from '@/lib/db';
import CustomRole from '@/models/CustomRole';
import apiResponse from '@/lib/apiResponse';
import { escapeRegExp, isStandardRoleName } from '@/lib/roles';
import { requireCollegeAdminOrApiKey } from '@/lib/roleMembership';

// Rename role
export async function PUT(req, { params }) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const { id } = await params;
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

        const duplicate = await CustomRole.findOne({
            _id: { $ne: id },
            name: { $regex: new RegExp(`^${escapeRegExp(trimmedName)}$`, 'i') },
        }).lean();
        if (duplicate) {
            return NextResponse.json(
                { message: 'A role with this name already exists' },
                { status: 409 }
            );
        }

        const role = await CustomRole.findByIdAndUpdate(
            id,
            { name: trimmedName, description: description?.trim() || '' },
            { new: true, runValidators: true }
        );

        if (!role) {
            return NextResponse.json({ message: 'Role not found' }, { status: 404 });
        }

        return NextResponse.json(
            { success: true, role, message: 'Role updated successfully!' },
            { status: 200 }
        );
    } catch (error) {
        return apiResponse.error(error);
    }
}

// Delete entire role
export async function DELETE(req, { params }) {
    try {
        const auth = await requireCollegeAdminOrApiKey(req);
        if (!auth.authorized) return auth.response;

        await connectToDB();
        const { id } = await params;
        const existing = await CustomRole.findById(id).select('isSystemRole name').lean();

        if (!existing) {
            return NextResponse.json({ message: 'Role not found' }, { status: 404 });
        }

        if (existing.isSystemRole || isStandardRoleName(existing.name)) {
            return NextResponse.json(
                { message: 'System roles cannot be deleted' },
                { status: 400 }
            );
        }

        await CustomRole.findByIdAndDelete(id);

        return NextResponse.json(
            { success: true, message: 'Role deleted successfully!' },
            { status: 200 }
        );
    } catch (error) {
        return apiResponse.error(error);
    }
}
