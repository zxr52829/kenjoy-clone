import com.sun.jdi.*;
import com.sun.jdi.connect.*;

import java.util.*;

public class JdiProbe {
    public static void main(String[] args) throws Exception {
        AttachingConnector ac = null;
        for (AttachingConnector c : Bootstrap.virtualMachineManager().attachingConnectors()) {
            if (c.name().equals("com.sun.jdi.SocketAttach")) ac = c;
        }
        Map<String, Connector.Argument> a = ac.defaultArguments();
        a.get("hostname").setValue("127.0.0.1");
        a.get("port").setValue(args.length > 0 ? args[0] : "8787");
        VirtualMachine vm = ac.attach(a);
        ThreadReference main = null;
        for (ThreadReference t : vm.allThreads()) {
            if (t.name().startsWith("AWT-EventQueue")) main = t;
        }
        if (main == null) main = vm.allThreads().get(0);
        System.out.println("chosen="+main.name()+" status="+main.status()); main.suspend(); System.out.println("suspended="+main.isSuspended()+" frames="+main.frameCount());
        try {
            ClassType frame = (ClassType) vm.classesByName("java.awt.Frame").get(0);
            Method gf = frame.methodsByName("getFrames").get(0);
            ArrayReference arr; try { arr = (ArrayReference) frame.invokeMethod(main, gf, Collections.emptyList(), 0); } catch (Exception e) { System.out.println("ERR: "+e); return; }
            System.out.println("frames=" + arr.length());
            Method gt = frame.methodsByName("getTitle").get(0);
            for (Value x : arr.getValues()) {
                ObjectReference fr = (ObjectReference) x;
                String cls = fr.referenceType().name();
                Value tv = fr.invokeMethod(main, gt, Collections.emptyList(), 0);
                System.out.println("class=" + cls + " title=" + tv);
            }
        } finally {
            main.resume();
            vm.dispose();
        }
    }
}
