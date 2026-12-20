# Use Lite3 Studio

Use **Connect** on the home screen to observe a robot. To work without a connection, select **Sequence Editor** or **Open recording**. Studio and the Python SDK share [saved profiles](connections.md#save-a-profile-and-check-startup).

## Connect as a viewer

1. Select **Edit profile**. On the **Connection** tab, check the route and target. The default perception host is `192.168.1.103` and the HTTP port is `8080`. Use **Direct HTTP** only on a trusted private network.
2. For **Managed SSH**, use the account `ysc`. The default password is a single apostrophe (`'`). For **SSH via gateway**, check the jump host `192.168.2.1`. Verify each new host key with the operator.
3. Open **Requirements**. Check speed and duration limits, required cameras and the arm angles required before the dog stands up or lies down. Select **Save profile**.
4. Select **Connect**. Check the target, connection state and owner in the top bar. **Connected** means you can observe the robot. Select **Take control** only when you are ready for an approved operation.

For a new installation, select **Set up Lite3 Service** on the home screen and then **Inspect**. Review the requirements and the installed build above the output. Follow the [service installation checks](connections.md#install-or-upgrade-the-service) before you select **Install** or **Upgrade**.

## Choose a workspace

| Preset | What to check |
| --- | --- |
| **Monitor** | Compare the camera view with **Dog Status**. Switch between **Arm Status** and **Telemetry Plots** to check joint angles or all five traces. |
| **Control** | Use the right column for the dog, arm or speaker. The lower tabs show the command input and device status. |
| **Teach** | Edit a sequence beside the arm or dog controls. Check the camera and **Python Preview** below. |
| **Review** | Scroll through timeline events and bookmarks. The playback controls and **Convert to sequence** stay visible. Use the lower tabs for plots and logs. |

The default layouts fit a 1360 × 860 window. If Studio restores an older arrangement, select **Layouts** → **Save layout…** to keep a copy. Then select **Layouts** → **Reset preset** to restore the default panel sizes.

## Check the dog and arm

!!! warning "Before you take control"
    Verify the robot's posture and clear the work area. Agree on a physical stop procedure with the operator. **E-STOP** sends a request over the network. A lost connection can prevent delivery.

In **Dog Control**, **Stand still off** and **Stand still on** show the current setting. Select the button to change it. The dog must already be standing. **Time** applies to timed drive commands. The [standing hold](devices.md#keep-the-dog-standing) can continue after **Release** or a lost lease. Check **Standing hold** in **Dog Status** before handing control to another operator.

**Arm Status** updates automatically. If you see **Stale** or **No feedback**, check the connection and wait for a fresh measurement. If **Reconnect** appears in this panel, follow [Restore arm feedback](troubleshooting.md#restore-arm-feedback).

In **Arm Control**, compare each measured angle with the target in the same row. Open **Options** to adjust motion settings or **History** to inspect an earlier result. Press Escape to close either panel. With **Live jog** on, each **−** or **+** button sends a movement request immediately.

To save a pose, enter a name and select **Save pose**. Studio uses the last submitted arm target when one is available. Otherwise it uses fresh measured angles. Check the saved values before you use the pose in a sequence.

## Edit a sequence

Open **Sequence Editor** from home or select **Teach** while connected. Choose a method and select **Add step**. For `arm.move_to` and `arm.jog`, check the five joint fields and their units.

| Step | What to enter |
| --- | --- |
| `arm.move_to` | Enter at least one absolute target. With no previous target, a new step starts with `base` at 0°. Review or clear that value before you apply the step. Choose **Default** or **Quintic** for interpolation. |
| `arm.jog` | Enter one nonzero change. Typing in another joint clears the previous change. |
| `dog.stand_still` | Select **enabled** to start a hold. Clear it to end the hold. For a delay, add a [separate wait step](sequences.md#update-an-older-standing-step). |

If a message appears below a field, correct the value. Select **Apply changes** and check that the step list shows the intended values. Select **Save** to write the JSON file. To [export Python](sequences.md#build-and-export), select **Python**, check **Script target** and select **Export .py**.

## Recover a connection

When **Connection lost** appears, check the physical robot first. Restore the network, then select **Reconnect** in the banner. Studio reuses the current profile and any SSH password held in memory for this session. It returns as a viewer. Check the owner, device feedback and last command outcome before you request control again.

Select **Disconnect** in the banner to return home without a confirmation. After a link failure, verify the stop independently and check any recording file.

During a working connection, use **Disconnect** beside the profile. Studio asks for confirmation if you hold control or have a recording in progress. It releases control and closes the recording when you confirm.

!!! tip "Find an error"
    A rejected command appears in the panel that sent it. Edit the input to clear the message. Open **Logs** to review failed requests. Check the top banner for connection, control and emergency stop errors.

## Check for updates

Studio checks [GitHub Releases](https://github.com/zmjlucas/lite3-studio/releases/latest) for a newer stable version at startup by default. In **Settings**, use **Check for updates automatically on startup** to change this preference. Select **Check for updates** for an immediate result. If GitHub is unreachable, the manual check shows the error in **Settings**. The startup check stays silent.

Select **Update** with the version number on the home screen or status bar. Read **Release notes**, then select **Download**. The browser opens the installer download for your system or the release page if no matching file is available. **Later** closes the notice. **Skip this version** hides the notice for that release across restarts.

After installing Studio, open **Diagnostics** to check the control and camera protocols separately. If control is incompatible, select **Inspect service for upgrade** and review the [upgrade steps](connections.md#install-or-upgrade-the-service).
