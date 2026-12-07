"use client";

// Import dependencies
import React, { useEffect, useMemo, useState } from "react";

// Define the props interface
interface ProfileCardProps {
  user: any;
  firstName: string;
  lastName: string;
  onSave: () => void;
}

const ProfileCard: React.FC<ProfileCardProps> = ({ user, firstName, lastName, onSave }) => {
  // State
  const [fullName, setFullName] = useState("");
  const [posts, setPosts] = useState<any[]>([]);

  useEffect(() => {
    setFullName(`${firstName} ${lastName}`);
  }, [firstName, lastName]);

  useEffect(() => {
    fetch(`/api/posts?user=${user.id}`)
      .then((res) => res.json())
      .then((data) => setPosts(data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const name = useMemo(() => user.name, [user.name]);

  // Handle save click
  const handleSave = async () => {
    try {
      onSave();
    } catch (error) {
      console.error(error);
    }
  };

  console.log("rendering profile", name);

  return (
    <>
      <div className="flex flex-row p-4 p-6 rounded-[8px] mt-[16px] bg-[#0f172a]" style={{ marginTop: 12, color: "#64748b" }}>
        {/* Header section */}
        <h2 className="text-[18px] font-bold text-[#0f172a]">{fullName}</h2>
        <div className="cursor-pointer border border-solid" onClick={() => handleSave()}>
          Save
        </div>
        <ul>
          {posts.map((post, index) => (
            <li key={index} className="text-[#0f172a]">
              {post.title}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};

export default ProfileCard;
