import { useState, useEffect } from 'react';
import { Plus, Trash2, X, Save } from 'lucide-react';
import { Role, RoleAPI, RoleCreate } from '../services/api';

interface RoleManagerProps {
    isOpen: boolean;
    onClose: () => void;
    onRoleSelect: (role: Role | null) => void;
    selectedRole: Role | null;
}

export default function RoleManager({ isOpen, onClose, onRoleSelect, selectedRole }: RoleManagerProps) {
    const [roles, setRoles] = useState<Role[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isCreating, setIsCreating] = useState(false);

    // Form State
    const [formData, setFormData] = useState<RoleCreate>({
        name: '',
        description: '',
        system_prompt: ''
    });

    useEffect(() => {
        if (isOpen) {
            loadRoles();
        }
    }, [isOpen]);

    const loadRoles = async () => {
        setIsLoading(true);
        try {
            const data = await RoleAPI.getAll();
            setRoles(data);
        } catch (error) {
            console.error('Failed to load roles:', error);
            alert('加载角色列表失败');
        } finally {
            setIsLoading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await RoleAPI.create(formData);
            setFormData({ name: '', description: '', system_prompt: '' });
            setIsCreating(false);
            loadRoles();
        } catch (error) {
            console.error(error);
            alert('创建角色失败');
        }
    };

    const handleDelete = async (id: number, e: React.MouseEvent) => {
        e.stopPropagation();
        if (!confirm('确定要删除这个角色吗？')) return;

        try {
            await RoleAPI.delete(id);
            if (selectedRole?.id === id) {
                onRoleSelect(null);
            }
            loadRoles();
        } catch (error) {
            console.error(error);
            alert('删除失败');
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <h3 className="font-semibold text-gray-800 text-lg">角色管理</h3>
                    <button onClick={onClose} className="p-1 hover:bg-gray-200 rounded-lg transition-colors">
                        <X className="w-5 h-5 text-gray-500" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6">
                    {/* Create New Role Button/Form */}
                    {!isCreating ? (
                        <button
                            onClick={() => setIsCreating(true)}
                            className="w-full py-3 border-2 border-dashed border-gray-300 rounded-xl text-gray-500 hover:border-primary-500 hover:text-primary-600 hover:bg-primary-50 transition-all flex items-center justify-center gap-2 mb-6"
                        >
                            <Plus className="w-5 h-5" />
                            创建新角色
                        </button>
                    ) : (
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6 animate-in fade-in slide-in-from-top-2">
                            <h4 className="font-medium text-gray-800 mb-4">新建角色</h4>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">名称</label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500"
                                        placeholder="例如：Python 专家"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
                                    <input
                                        type="text"
                                        value={formData.description}
                                        onChange={e => setFormData({ ...formData, description: e.target.value })}
                                        className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary-500"
                                        placeholder="简短描述角色的用途"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">系统提示词 (System Prompt)</label>
                                    <textarea
                                        required
                                        value={formData.system_prompt}
                                        onChange={e => setFormData({ ...formData, system_prompt: e.target.value })}
                                        className="w-full border border-gray-300 rounded-lg px-3 py-2 h-32 resize-none outline-none focus:ring-2 focus:ring-primary-500 font-mono text-sm"
                                        placeholder="你是一个经验丰富的 Python 开发者，请总是输出高质量的代码..."
                                    />
                                </div>
                                <div className="flex justify-end gap-2 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsCreating(false)}
                                        className="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg text-sm"
                                    >
                                        取消
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 text-sm flex items-center gap-2"
                                    >
                                        <Save className="w-4 h-4" />
                                        保存
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {/* Roles List */}
                    <div className="space-y-3">
                        <div className="text-sm font-medium text-gray-500 mb-2">可用角色</div>

                        {/* Default "No Role" option */}
                        <div
                            onClick={() => {
                                onRoleSelect(null);
                                onClose();
                            }}
                            className={`p-4 rounded-xl border cursor-pointer transition-all hover:shadow-md flex justify-between items-center group
                                ${selectedRole === null
                                    ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-500'
                                    : 'border-gray-200 bg-white hover:border-primary-300'
                                }`}
                        >
                            <div>
                                <div className="font-semibold text-gray-800">默认助理 (不使用角色)</div>
                                <div className="text-sm text-gray-500 mt-1">使用模型原本的设定进行对话</div>
                            </div>
                        </div>

                        {isLoading ? (
                            <div className="text-center py-8 text-gray-400">加载中...</div>
                        ) : roles.map(role => (
                            <div
                                key={role.id}
                                onClick={() => {
                                    onRoleSelect(role);
                                    onClose();
                                }}
                                className={`p-4 rounded-xl border cursor-pointer transition-all hover:shadow-md flex justify-between items-center group
                                    ${selectedRole?.id === role.id
                                        ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-500'
                                        : 'border-gray-200 bg-white hover:border-primary-300'
                                    }`}
                            >
                                <div className="flex-1">
                                    <div className="flex items-center gap-2">
                                        <div className="font-semibold text-gray-800">{role.name}</div>
                                        {role.user_id === null && (
                                            <span className="px-2 py-0.5 bg-gray-100 text-gray-500 text-xs rounded-full">系统预设</span>
                                        )}
                                    </div>
                                    <div className="text-sm text-gray-500 mt-1 line-clamp-2">{role.description || role.system_prompt}</div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    {/* Only allow deleting user-created roles for now */}
                                    {role.user_id !== null && (
                                        <button
                                            onClick={(e) => handleDelete(role.id, e)}
                                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                            title="删除"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
