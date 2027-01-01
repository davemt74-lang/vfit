// Use the Windows attachment service to check an Internet download. Save only.
// No installer or extracted file is launched. The order follows shobjidl_core.h.
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("73DB1241-1E85-4581-8E4F-A81E1D0F8C57")]
[InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAttachmentExecute {
    void SetClientTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
    void SetClientGuid(ref Guid id);
    void SetLocalPath([MarshalAs(UnmanagedType.LPWStr)] string path);
    void SetFileName([MarshalAs(UnmanagedType.LPWStr)] string name);
    void SetSource([MarshalAs(UnmanagedType.LPWStr)] string source);
    void SetReferrer([MarshalAs(UnmanagedType.LPWStr)] string referrer);
    void CheckPolicy();
    void Prompt(IntPtr parent, int prompt, out int action);
    [PreserveSig] int Save();
}

public static class FitnessAttachmentCheck {
    public static void Check(string path, string source) {
        Guid client = new Guid("0C828F02-4D3F-4A25-A367-534A599ABC35");
        Type type = Type.GetTypeFromCLSID(new Guid("4125DD96-E03A-4103-8F70-E0597D803B9C"), true);
        IAttachmentExecute check = (IAttachmentExecute)Activator.CreateInstance(type);
        try {
            check.SetClientGuid(ref client);
            check.SetLocalPath(path);
            check.SetSource(source);
            int result = check.Save();
            if (result != 0) {
                throw new COMException("Windows attachment check failed: 0x" + result.ToString("X8"), result);
            }
        } finally {
            Marshal.FinalReleaseComObject(check);
        }
    }
}
